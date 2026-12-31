import type { Server, Socket } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../../core/src/events';
import type { Room } from '../../../core/src/types';
import {
  createComponentLogger,
  readLoggingConfig,
  toLoggableError,
} from '../../../../../apps/platform/server/logging/logger';
import {
  attachSocketEventDebugLogging,
  createSocketLogger,
} from '../../../../../apps/platform/server/logging/socketLogger';
import { startSocketHandlerInstrumentation } from '../../../../../apps/platform/server/observability/socketHandlerMetrics';
import {
  recordNamespaceConnection,
  recordNamespaceDisconnect,
} from '../../../../../apps/platform/server/observability/socketNamespaceMetrics';
import { createSocketRateLimiter } from '../../../../../apps/platform/server/observability/rateLimit';
import {
  authorizePartyJoin,
  createAbsentPlayerRecheck,
  isPlayerAbsent,
  markPlayerConnected,
  markPlayerDisconnected,
  getOwnPlayer,
  normalizeJoinToken,
  normalizeStablePlayerId,
  readFiniteNumber,
  readString,
  syncRoomHostAfterJoin,
} from '../../../../../apps/platform/server/party/gameAuth';
import { createPartyMemory } from '../../../../../apps/platform/server/party/partyMemory';
import { MIN_PLAYERS } from '../../../core/src/constants';
import { GUESS_TIMEOUT_MS } from '../config/constants';
import {
  createRoom,
  getRoom,
  deleteRoom,
  clearRoomCleanup,
  scheduleRoomCleanup,
  getSessionRoom,
  setSessionToRoom,
  setHost,
} from '../models/room';
import { persistWord } from '../utils/wordLibrary';
import { createPlayer, setSocketIndex, getSocketIndex, deleteSocketIndex } from '../models/player';
import { broadcastRoom, sendRoomToPlayer } from '../managers/broadcastManager';
import {
  setInfiltratorCount,
  setDiscussionDuration,
  setTargetScore,
  addWordToLibrary,
  startRound,
  submitDescription,
  submitVote as gameSubmitVote,
  allVotesSubmitted,
  startVoting,
  resolveVotes,
  checkSkipVoting,
  isGameMode,
  handleInfiltratorGuess,
  skipGuess as doSkipGuess,
  skipCurrentDescription,
  resetForLobby,
  resetForNewRound,
  syncDescriptionTurn,
} from '../managers/gameManager';

const GAME_ID = 'imposter';

/** Words each party has already played; entries disappear together with the party. */
const getSeenWords = createPartyMemory();

// Per-socket rate limit shared by the in-match gameplay actions
// (submitDescription, submitVote) — each is otherwise unbounded once a
// socket is authorized into a room, so a scripted client could flood
// either at an arbitrary rate. Generous relative to real play (turn/phase
// checks already prevent a legitimate player from acting out of turn), so
// this only bounds automated flooding. See docs/adding-a-new-game.md's
// "Rate limiting" section for the pattern.
const gameplayRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 20 });

// submitWord feeds the shared, persisted word library that seeds every future
// room, so it gets a much tighter bound than in-round actions.
const submitWordRateLimit = createSocketRateLimiter({ windowMs: 10_000, max: 5 });

type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

const discussionTimers = new Map<string, ReturnType<typeof setTimeout>>();
const guessTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearDiscussionTimer(roomCode: string): void {
  const timer = discussionTimers.get(roomCode);
  if (timer) {
    clearTimeout(timer);
    discussionTimers.delete(roomCode);
  }
}

function clearGuessTimer(roomCode: string): void {
  const timer = guessTimers.get(roomCode);
  if (timer) {
    clearTimeout(timer);
    guessTimers.delete(roomCode);
  }
}

export function clearRoomTimers(roomCode: string): void {
  clearDiscussionTimer(roomCode);
  clearGuessTimer(roomCode);
}

function verifyPlayer(socket: GameSocket, roomCode: string, playerId: string): boolean {
  const idx = getSocketIndex(socket.id);
  return idx !== undefined && idx.roomCode === roomCode && idx.playerId === playerId;
}

function restoreOwnerAsHost(room: Room): void {
  const owner = room.players[room.ownerId];
  if (owner?.connected && room.hostId !== owner.id) {
    setHost(room, owner.id);
  }
}

function reassignHostAfterDeparture(room: Room, departedPlayerId: string): void {
  if (room.hostId !== departedPlayerId) {
    return;
  }

  const nextHost = Object.values(room.players).find((candidate) => candidate.connected);
  setHost(room, nextHost?.id ?? null);
}

/** The caught infiltrator is gone: don't block the round until GUESS_TIMEOUT_MS. */
function skipAbsentGuess(room: Room): void {
  if (!room.waitingForGuess) return;
  if (!room.revealedInfiltrators.every((id) => isPlayerAbsent(room.players[id]))) return;
  clearGuessTimer(room.code);
  doSkipGuess(room);
}

/** `left` = deliberately gone, so nobody waits; a dropped socket gets the grace period. */
function handlePlayerGone(room: Room, playerId: string, left: boolean): void {
  const player = room.players[playerId];
  if (!player) {
    return;
  }

  markPlayerDisconnected(player);
  if (left) player.disconnectedAt = null;
  player.socketId = null;

  if (room.phase === 'description') {
    syncDescriptionTurn(room);
  }

  skipAbsentGuess(room);

  reassignHostAfterDeparture(room, player.id);
  restoreOwnerAsHost(room);
}

function removePlayerFromRoom(room: Room, playerId: string): void {
  delete room.players[playerId];
  room.descriptionOrder = room.descriptionOrder.filter((id) => id !== playerId);
  delete room.descriptions[playerId];
  delete room.votes[playerId];
  room.infiltratorIds = room.infiltratorIds.filter((id) => id !== playerId);
  room.revealedInfiltrators = room.revealedInfiltrators.filter((id) => id !== playerId);

  for (const [voterId, targetId] of Object.entries(room.votes)) {
    if (targetId === playerId) {
      delete room.votes[voterId];
    }
  }

  if (room.currentDescriberId === playerId) {
    room.currentDescriberId = null;
  }
}

export function registerGame(io: Server, namespace = `/g/${GAME_ID}`): void {
  const nsp = io.of(namespace);
  const gameLogger = createComponentLogger('game-server', { gameId: GAME_ID, namespace });
  const socketEventDebugEnabled = readLoggingConfig().socketEvents;

  nsp.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    socket.data.sessionId = auth.sessionId;
    socket.data.joinToken = auth.joinToken || auth.token;
    socket.data.playerId = auth.playerId;
    next();
  });

  /**
   * Arm the discussion → voting timer whenever the room is in `discussion`
   * without one. Every path that can enter the phase (last clue submitted,
   * host skip, the last pending describer disconnecting or leaving) and every
   * path that can revive a room whose timers were cleared (a player
   * reconnecting after everyone dropped) must call this; otherwise the room
   * would stay in `discussion` forever.
   */
  function ensureDiscussionTimer(room: Room): void {
    if (room.phase !== 'discussion' || discussionTimers.has(room.code)) return;

    if (room.discussionEndsAt === null) {
      room.discussionEndsAt = Date.now() + room.discussionDurationMs;
    }

    const timer = setTimeout(
      () => {
        discussionTimers.delete(room.code);
        if (getRoom(room.code) !== room || room.phase !== 'discussion') return;
        startVoting(room);
        broadcastRoom(nsp, room);
      },
      Math.max(0, room.discussionEndsAt - Date.now())
    );
    discussionTimers.set(room.code, timer);
  }

  const absentPlayerRecheck = createAbsentPlayerRecheck((err) =>
    gameLogger.error({ err: toLoggableError(err) }, 'absent player recheck failed')
  );

  /** Close the vote once every connected player has voted. */
  function resolveVotesIfComplete(room: Room): boolean {
    if (room.phase !== 'voting') return false;
    if (!Object.values(room.players).some((player) => player.connected)) return false;
    if (!allVotesSubmitted(room)) return false;
    closeVoting(room);
    return true;
  }

  function closeVoting(room: Room): void {
    resolveVotes(room);

    if (room.waitingForGuess) {
      clearGuessTimer(room.code);
      const timer = setTimeout(() => {
        if (room.waitingForGuess) {
          doSkipGuess(room);
          broadcastRoom(nsp, room);
        }
        guessTimers.delete(room.code);
      }, GUESS_TIMEOUT_MS);
      guessTimers.set(room.code, timer);
    }
  }

  /**
   * Continue without players who dropped and did not come back within the grace
   * period: otherwise a missing voter, describer or caught infiltrator would
   * block the round.
   */
  function scheduleAbsentPlayerRecheck(room: Room): void {
    absentPlayerRecheck.schedule(room.code, () => {
      if (getRoom(room.code) !== room) return;
      // Everyone left again: wait for a player instead of playing on alone.
      if (!Object.values(room.players).some((player) => player.connected)) return;
      if (room.phase === 'description') {
        syncDescriptionTurn(room);
        ensureDiscussionTimer(room);
      } else if (room.waitingForGuess) {
        skipAbsentGuess(room);
      } else if (!resolveVotesIfComplete(room)) {
        return;
      }
      broadcastRoom(nsp, room);
    });
  }

  nsp.on('connection', (socket: GameSocket) => {
    const socketLogger = createSocketLogger(gameLogger, socket);

    attachSocketEventDebugLogging(socket, socketLogger, socketEventDebugEnabled);
    socketLogger.debug('game client connected');
    recordNamespaceConnection({ namespace, gameId: GAME_ID }, nsp);

    socket.on('autoJoinRoom', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'autoJoinRoom', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        const sessionId = readString(data?.sessionId)?.trim();
        if (!sessionId) {
          return respond({ ok: false, error: 'Missing session info' });
        }

        const stablePlayerId =
          normalizeStablePlayerId(data.playerId) ?? normalizeStablePlayerId(socket.data.playerId);
        const joinToken = normalizeJoinToken(data.joinToken, socket.data.joinToken);

        // Validate the platform joinToken against the active party match and
        // derive authoritative player identity + host from party state.
        const authorization = authorizePartyJoin(GAME_ID, sessionId, stablePlayerId, joinToken);
        if (!authorization.ok) {
          socketLogger.warn(
            { sessionId, playerId: stablePlayerId, reason: authorization.reason },
            'autoJoinRoom rejected: unauthorized imposter party member'
          );
          return respond({ ok: false, error: authorization.error });
        }

        const authorizedPlayerId = authorization.member.playerId;
        const name = authorization.member.name;

        const mappedRoomCode = getSessionRoom(sessionId);
        const mappedRoom = mappedRoomCode ? getRoom(mappedRoomCode) : undefined;

        if (!mappedRoom) {
          const { room, hostId, resumeToken } = createRoom(
            name,
            socket.id,
            authorizedPlayerId,
            authorization.locale,
            getSeenWords(authorization.party)
          );
          setSessionToRoom(sessionId, room.code);
          socket.join(room.code);
          syncRoomHostAfterJoin(room, authorization.hostPlayerId, !authorization.hostConnected);
          broadcastRoom(nsp, room);
          socketLogger.info(
            {
              roomCode: room.code,
              playerId: hostId,
              sessionId,
            },
            'created imposter room'
          );
          return respond({ ok: true, roomCode: room.code, playerId: hostId, resumeToken });
        }

        if (mappedRoom.players[authorizedPlayerId]) {
          const existingPlayer = mappedRoom.players[authorizedPlayerId];

          if (existingPlayer.socketId && existingPlayer.socketId !== socket.id) {
            deleteSocketIndex(existingPlayer.socketId);
          }

          existingPlayer.socketId = socket.id;
          markPlayerConnected(Object.values(mappedRoom.players), existingPlayer);
          setSocketIndex(socket.id, mappedRoom.code, existingPlayer.id);
          clearRoomCleanup(mappedRoom.code);
          syncRoomHostAfterJoin(
            mappedRoom,
            authorization.hostPlayerId,
            !authorization.hostConnected
          );

          socket.join(mappedRoom.code);
          ensureDiscussionTimer(mappedRoom);
          scheduleAbsentPlayerRecheck(mappedRoom);
          broadcastRoom(nsp, mappedRoom);
          socketLogger.info(
            {
              roomCode: mappedRoom.code,
              playerId: existingPlayer.id,
              sessionId,
              resumed: true,
            },
            'player rejoined imposter room'
          );
          return respond({
            ok: true,
            roomCode: mappedRoom.code,
            playerId: existingPlayer.id,
            resumeToken: existingPlayer.resumeToken,
          });
        }

        // A kick only removes the player from this match, not from the party,
        // so without this the kicked member's client would simply rejoin.
        if (mappedRoom.kickedPlayerIds.includes(authorizedPlayerId)) {
          return respond({ ok: false, error: 'You were removed from the lobby' });
        }

        if (mappedRoom.phase !== 'lobby') {
          return respond({ ok: false, error: 'Game already started' });
        }

        const nameExists = Object.values(mappedRoom.players).some(
          (player) => player.name.toLowerCase() === name.toLowerCase()
        );
        if (nameExists) {
          return respond({ ok: false, error: 'Name already taken' });
        }

        const player = createPlayer(name, false, authorizedPlayerId);
        player.socketId = socket.id;
        mappedRoom.players[player.id] = player;
        setSocketIndex(socket.id, mappedRoom.code, player.id);
        clearRoomCleanup(mappedRoom.code);
        syncRoomHostAfterJoin(mappedRoom, authorization.hostPlayerId, !authorization.hostConnected);

        socket.join(mappedRoom.code);
        broadcastRoom(nsp, mappedRoom);
        socketLogger.info(
          {
            roomCode: mappedRoom.code,
            playerId: player.id,
            sessionId,
            resumed: false,
          },
          'player joined existing imposter room'
        );
        respond({
          ok: true,
          roomCode: mappedRoom.code,
          playerId: player.id,
          resumeToken: player.resumeToken,
        });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'autoJoinRoom failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('resumePlayer', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'resumePlayer', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });

        const player = getOwnPlayer(room.players, data.playerId);
        if (!player) return respond({ ok: false, error: 'Player not found' });
        if (player.resumeToken !== data.resumeToken) {
          socketLogger.warn(
            { roomCode: room.code, playerId: data.playerId },
            'resumePlayer rejected: invalid imposter resume token'
          );
          return respond({ ok: false, error: 'Invalid resume token' });
        }

        if (player.socketId) deleteSocketIndex(player.socketId);

        player.socketId = socket.id;
        markPlayerConnected(Object.values(room.players), player);
        if (player.id === room.ownerId) {
          setHost(room, player.id);
        } else if (player.isHost && room.hostId === null) {
          setHost(room, player.id);
        }
        setSocketIndex(socket.id, room.code, player.id);
        clearRoomCleanup(room.code);

        socket.join(room.code);
        ensureDiscussionTimer(room);
        scheduleAbsentPlayerRecheck(room);
        broadcastRoom(nsp, room);
        socketLogger.info(
          {
            roomCode: room.code,
            playerId: player.id,
          },
          'resumed imposter player'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'resumePlayer failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('leaveRoom', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'leaveRoom', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }

        const room = getRoom(data.roomCode);
        if (!room) {
          return respond({ ok: false, error: 'Room not found' });
        }

        const player = getOwnPlayer(room.players, data.playerId);
        if (!player) {
          return respond({ ok: false, error: 'Player not found' });
        }

        socket.leave(data.roomCode);
        deleteSocketIndex(socket.id);

        if (room.phase !== 'lobby' && room.phase !== 'ended') {
          handlePlayerGone(room, data.playerId, true);

          const anyConnected = Object.values(room.players).some((candidate) => candidate.connected);
          if (!anyConnected) {
            clearRoomTimers(room.code);
            scheduleRoomCleanup(room.code);
          } else {
            ensureDiscussionTimer(room);
            scheduleAbsentPlayerRecheck(room);
          }

          broadcastRoom(nsp, room);
          return respond({ ok: true });
        }

        removePlayerFromRoom(room, data.playerId);

        if (Object.keys(room.players).length === 0) {
          clearDiscussionTimer(room.code);
          clearGuessTimer(room.code);
          deleteRoom(room.code);
          socketLogger.info({ roomCode: room.code }, 'deleted empty imposter room after leave');
          return respond({ ok: true });
        }

        if (room.ownerId === data.playerId) {
          room.ownerId =
            room.hostId && room.players[room.hostId]
              ? room.hostId
              : Object.values(room.players)[0]!.id;
        }

        if (room.hostId === data.playerId || !room.hostId || !room.players[room.hostId]) {
          setHost(room, room.ownerId);
        }

        broadcastRoom(nsp, room);
        socketLogger.info(
          {
            roomCode: room.code,
            playerId: data.playerId,
            remainingPlayers: Object.keys(room.players).length,
          },
          'player left imposter room'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'leaveRoom failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('kickPlayer', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'kickPlayer', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }

        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          return respond({ ok: false, error: 'Only host can kick players' });
        }
        if (room.phase !== 'lobby') {
          return respond({ ok: false, error: 'Can only kick players in the lobby' });
        }
        if (data.targetId === data.playerId) {
          return respond({ ok: false, error: 'Host cannot kick themselves' });
        }

        const target = getOwnPlayer(room.players, data.targetId);
        if (!target) {
          return respond({ ok: false, error: 'Player not found' });
        }

        const kickedSocket = target.socketId ? nsp.sockets.get(target.socketId) : undefined;
        if (target.socketId) {
          deleteSocketIndex(target.socketId);
        }
        kickedSocket?.leave(room.code);
        kickedSocket?.emit('kicked', 'You were removed from the lobby');

        removePlayerFromRoom(room, data.targetId);
        room.kickedPlayerIds.push(data.targetId);

        if (Object.keys(room.players).length === 0) {
          clearDiscussionTimer(room.code);
          clearGuessTimer(room.code);
          deleteRoom(room.code);
          socketLogger.info({ roomCode: room.code }, 'deleted empty imposter room after kick');
          return respond({ ok: true });
        }

        broadcastRoom(nsp, room);
        socketLogger.info(
          {
            roomCode: room.code,
            hostPlayerId: data.playerId,
            targetPlayerId: data.targetId,
          },
          'host kicked player from imposter room'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'kickPlayer failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('requestState', (data) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'requestState', GAME_ID);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          instrumentation.finishRejected();
          return;
        }
        const room = getRoom(data.roomCode);
        if (!room) {
          instrumentation.finishRejected();
          return;
        }
        sendRoomToPlayer(nsp, room, data.playerId);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'requestState failed unexpectedly');
      }
    });

    socket.on('configureLobby', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(
        namespace,
        'configureLobby',
        GAME_ID
      );
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId)
          return respond({ ok: false, error: 'Only host can configure' });
        if (room.phase !== 'lobby')
          return respond({ ok: false, error: 'Can only configure in lobby' });

        const infiltratorCount = readFiniteNumber(data.infiltratorCount);
        const discussionDurationMs = readFiniteNumber(data.discussionDurationMs);
        const targetScore = readFiniteNumber(data.targetScore);
        if (
          infiltratorCount === undefined ||
          discussionDurationMs === undefined ||
          targetScore === undefined ||
          (data.mode !== undefined && !isGameMode(data.mode))
        ) {
          return respond({ ok: false, error: 'Invalid request' });
        }

        const previousConfig = {
          infiltratorCount: room.infiltratorCount,
          discussionDurationMs: room.discussionDurationMs,
          targetScore: room.targetScore,
        };

        const infiltratorError = setInfiltratorCount(room, infiltratorCount);
        if (infiltratorError) {
          return respond({ ok: false, error: infiltratorError });
        }

        if (discussionDurationMs !== room.discussionDurationMs) {
          const timerError = setDiscussionDuration(room, discussionDurationMs);
          if (timerError) {
            room.infiltratorCount = previousConfig.infiltratorCount;
            return respond({ ok: false, error: timerError });
          }
        }

        if (targetScore !== room.targetScore) {
          const targetError = setTargetScore(room, targetScore);
          if (targetError) {
            room.infiltratorCount = previousConfig.infiltratorCount;
            room.discussionDurationMs = previousConfig.discussionDurationMs;
            return respond({ ok: false, error: targetError });
          }
        }

        if (isGameMode(data.mode)) room.mode = data.mode;

        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'configureLobby failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('submitWord', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'submitWord', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!submitWordRateLimit.check(socket.id)) {
          return respond({ ok: false, error: 'Too many requests — slow down' });
        }
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (!room.players[data.playerId]) return respond({ ok: false, error: 'Player not found' });
        if (room.phase !== 'lobby')
          return respond({ ok: false, error: 'Can only submit words in lobby' });

        const word = readString(data.word);
        if (word === undefined) {
          return respond({ ok: false, error: 'Word must be text' });
        }

        const err = addWordToLibrary(room, word);
        if (err) return respond({ ok: false, error: err });

        persistWord(word.trim(), room.locale);
        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'submitWord failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('startGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'startGame', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          socketLogger.warn(
            { roomCode: room.code, playerId: data.playerId },
            'startGame rejected: actor is not imposter host'
          );
          return respond({ ok: false, error: 'Only host can start' });
        }
        if (room.phase !== 'lobby') return respond({ ok: false, error: 'Game already started' });

        const connected = Object.values(room.players).filter((player) => player.connected);
        if (connected.length < MIN_PLAYERS) {
          return respond({ ok: false, error: `Need at least ${MIN_PLAYERS} players` });
        }

        if (room.infiltratorCount >= connected.length) {
          return respond({ ok: false, error: 'Infiltrator count must be less than player count' });
        }

        startRound(room);
        broadcastRoom(nsp, room);
        socketLogger.info(
          {
            roomCode: room.code,
            hostPlayerId: data.playerId,
            connectedPlayers: connected.length,
          },
          'started imposter game'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'startGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('submitDescription', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(
        namespace,
        'submitDescription',
        GAME_ID
      );
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!gameplayRateLimit.check(socket.id)) {
          return respond({ ok: false, error: 'Too many requests — slow down' });
        }
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });

        const description = readString(data.description);
        if (description === undefined) {
          return respond({ ok: false, error: 'Description must be text' });
        }

        const err = submitDescription(room, data.playerId, description);
        if (err) return respond({ ok: false, error: err });

        ensureDiscussionTimer(room);

        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'submitDescription failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('skipDescriptionTurn', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(
        namespace,
        'skipDescriptionTurn',
        GAME_ID
      );
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          return respond({ ok: false, error: 'Only host can skip clue turns' });
        }

        const err = skipCurrentDescription(room);
        if (err) return respond({ ok: false, error: err });

        ensureDiscussionTimer(room);

        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error(
          { err: toLoggableError(err) },
          'skipDescriptionTurn failed unexpectedly'
        );
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('submitVote', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'submitVote', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!gameplayRateLimit.check(socket.id)) {
          return respond({ ok: false, error: 'Too many requests — slow down' });
        }
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });

        const targetId = readString(data.targetId);
        if (targetId === undefined) {
          return respond({ ok: false, error: 'Invalid request' });
        }

        const err = gameSubmitVote(room, data.playerId, targetId);
        if (err) return respond({ ok: false, error: err });

        resolveVotesIfComplete(room);

        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'submitVote failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('skipVoting', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'skipVoting', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          return respond({ ok: false, error: 'Only host can skip waiting' });
        }
        const round = readFiniteNumber(data.round);
        if (round === undefined) return respond({ ok: false, error: 'Invalid request' });

        const err = checkSkipVoting(room, round);
        if (err) return respond({ ok: false, error: err });

        closeVoting(room);
        broadcastRoom(nsp, room);
        socketLogger.info(
          { roomCode: room.code, currentRound: round },
          'imposter host moved on without waiting'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'skipVoting failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('guessWord', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'guessWord', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });

        if (!room.revealedInfiltrators.includes(data.playerId)) {
          return respond({ ok: false, error: 'Only caught infiltrators can guess' });
        }

        const guess = readString(data.guess);
        if (guess === undefined) {
          return respond({ ok: false, error: 'Guess must be text' });
        }

        const err = handleInfiltratorGuess(room, guess);
        if (err) return respond({ ok: false, error: err });

        clearGuessTimer(room.code);
        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'guessWord failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('skipGuess', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'skipGuess', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          return respond({ ok: false, error: 'Only host can skip the guess' });
        }
        if (room.phase !== 'reveal')
          return respond({ ok: false, error: 'Can only skip in reveal phase' });
        if (!room.waitingForGuess) return respond({ ok: false, error: 'Not waiting for a guess' });

        clearGuessTimer(room.code);
        doSkipGuess(room);
        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'skipGuess failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('nextRound', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'nextRound', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          return respond({ ok: false, error: 'Only host can start next round' });
        }
        if (room.phase !== 'reveal')
          return respond({ ok: false, error: 'Can only advance from reveal' });

        clearGuessTimer(room.code);
        resetForNewRound(room);
        startRound(room);
        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'nextRound failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('endGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'endGame', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId)
          return respond({ ok: false, error: 'Only host can end game' });
        if (room.phase !== 'reveal')
          return respond({ ok: false, error: 'Can only end game from reveal' });

        clearGuessTimer(room.code);
        room.phase = 'ended';
        broadcastRoom(nsp, room);
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'endGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('restartGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'restartGame', GAME_ID);
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!verifyPlayer(socket, data.roomCode, data.playerId)) {
          socketLogger.warn(
            { roomCode: data.roomCode, playerId: data.playerId },
            'restartGame rejected: unauthorized imposter player'
          );
          return respond({ ok: false, error: 'Unauthorized' });
        }
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (room.hostId !== data.playerId) {
          socketLogger.warn(
            { roomCode: room.code, playerId: data.playerId },
            'restartGame rejected: actor is not imposter host'
          );
          return respond({ ok: false, error: 'Only host can restart' });
        }

        clearDiscussionTimer(room.code);
        clearGuessTimer(room.code);
        resetForLobby(room);
        broadcastRoom(nsp, room);
        socketLogger.info(
          {
            roomCode: room.code,
            hostPlayerId: room.hostId,
          },
          'restarted imposter game'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'restartGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('disconnect', (reason) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'disconnect');
      try {
        const index = getSocketIndex(socket.id);
        if (!index) {
          socketLogger.debug({ reason }, 'imposter client disconnected before room binding');
          recordNamespaceDisconnect({ namespace, gameId: GAME_ID }, nsp);
          instrumentation.finishSuccess();
          return;
        }

        const room = getRoom(index.roomCode);
        if (room) {
          const player = room.players[index.playerId];
          if (player) {
            handlePlayerGone(room, player.id, false);

            const anyConnected = Object.values(room.players).some(
              (candidate) => candidate.connected
            );
            if (!anyConnected) {
              clearRoomTimers(room.code);
              scheduleRoomCleanup(room.code);
              gameLogger.info({ roomCode: room.code }, 'scheduled imposter room cleanup');
            } else {
              ensureDiscussionTimer(room);
              scheduleAbsentPlayerRecheck(room);
            }

            broadcastRoom(nsp, room);
          }
        }
        deleteSocketIndex(socket.id);
        socketLogger.info(
          {
            reason,
            roomCode: index.roomCode,
            playerId: index.playerId,
          },
          'imposter client disconnected'
        );
        recordNamespaceDisconnect({ namespace, gameId: GAME_ID }, nsp);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'imposter disconnect handling failed');
      }
    });
  });
}
