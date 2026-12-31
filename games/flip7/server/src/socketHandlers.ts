import type { Server, Socket, Namespace } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '../../core/src/events';
import type { Room } from '../../core/src/types';
import {
  createComponentLogger,
  readLoggingConfig,
  toLoggableError,
} from '../../../../apps/platform/server/logging/logger';
import {
  attachSocketEventDebugLogging,
  createSocketLogger,
} from '../../../../apps/platform/server/logging/socketLogger';
import { startSocketHandlerInstrumentation } from '../../../../apps/platform/server/observability/socketHandlerMetrics';
import {
  recordNamespaceConnection,
  recordNamespaceDisconnect,
} from '../../../../apps/platform/server/observability/socketNamespaceMetrics';
import { createSocketRateLimiter } from '../../../../apps/platform/server/observability/rateLimit';
import {
  assignHost,
  authorizePartyJoin,
  createAbsentPlayerRecheck,
  markPlayerConnected,
  markPlayerDisconnected,
  normalizeJoinToken,
  normalizeStablePlayerId,
  readFiniteNumber,
  readString,
  syncRoomHostAfterJoin,
  syncRoomHostFromParty,
} from '../../../../apps/platform/server/party/gameAuth';
import {
  MAX_TARGET_SCORE,
  MIN_PLAYERS,
  MIN_TARGET_SCORE,
  ROUND_END_DISPLAY_MS,
  ROOM_IDLE_TIMEOUT_MS,
  ROOM_ENDED_CLEANUP_MS,
  TARGET_SCORE_STEP,
} from '../../core/src/constants';
import { getPartyByActiveMatch } from '../../../../apps/platform/server/party/partyStore';
import {
  createRoom,
  getRoom,
  setSessionToRoom,
  getSessionRoom,
  getRoomSession,
  clearRoomCleanup,
  scheduleRoomCleanup,
} from './models/room';
import { createPlayer, setSocketIndex, getSocketIndex, deleteSocketIndex } from './models/player';
import {
  broadcastRoom,
  sendRoomToPlayer,
  broadcastActionResolved,
} from './managers/broadcastManager';
import {
  startRound,
  playerHit,
  playerStay,
  chooseActionTarget,
  computeWinners,
  popResolvedAction,
  skipWaiting,
  autoPlayDisconnectedPlayers,
} from './managers/roundManager';
import {
  transitionToPlaying,
  transitionToRoundEnd,
  transitionToEnded,
  transitionToLobby,
} from './managers/phaseManager';

type Flip7Socket = Socket<ClientToServerEvents, ServerToClientEvents>;

const GAME_ID = 'flip7';

// Per-socket rate limit shared by the in-match gameplay actions (hit, stay,
// chooseActionTarget) — each is otherwise unbounded once a socket is
// authorized into a room, so a scripted client could flood any of them at
// an arbitrary rate. Generous relative to real play (turn order and phase
// checks already prevent a legitimate player from acting out of turn), so
// this only bounds automated flooding. See docs/adding-a-new-game.md's
// "Rate limiting" section for the pattern.
const gameplayRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 20 });

/**
 * Re-derive `room.hostId` from the live platform party before checking it.
 * Without this, if the platform party's host changes while both the old
 * and new host remain connected to this room, the room's own `hostId`
 * pointer stays stale until the next join/disconnect event — letting a
 * former host keep host-only privileges and blocking the real new host.
 * Mirrors Scout's `syncRoomHostFromActiveParty`, the gold-standard pattern
 * this contract is documented against.
 */
function syncRoomHostFromActiveParty(room: Room): boolean {
  const sessionId = getRoomSession(room.code);
  const party = sessionId ? getPartyByActiveMatch(sessionId, GAME_ID) : undefined;
  if (!party) return false;
  syncRoomHostFromParty(room, party.hostPlayerId);
  return true;
}

function verifyIsHost(socket: Flip7Socket, room: Room): boolean {
  syncRoomHostFromActiveParty(room);

  const index = getSocketIndex(socket.id);
  if (!index || index.roomCode !== room.code || index.playerId !== room.hostId) return false;

  const player = room.players[index.playerId];
  return player?.connected === true && player.socketId === socket.id;
}

function verifyPlayerInRoom(socket: Flip7Socket, roomCode: string): string | null {
  const index = getSocketIndex(socket.id);
  if (!index || index.roomCode !== roomCode) return null;
  return index.playerId;
}

function detachIndexedSocket(nsp: Namespace, socketId: string): void {
  const index = getSocketIndex(socketId);
  if (!index) return;
  const room = getRoom(index.roomCode);
  if (room) {
    const player = room.players[index.playerId];
    if (player?.socketId === socketId) {
      player.connected = false;
      player.socketId = null;
    }
  }
  deleteSocketIndex(socketId);
  nsp.sockets.get(socketId)?.leave(index.roomCode);
}

function bindPlayerToSocket(
  nsp: Namespace,
  socket: Flip7Socket,
  room: Room,
  playerId: string
): void {
  const player = room.players[playerId];
  if (!player) return;

  if (player.socketId && player.socketId !== socket.id) {
    const prev = player.socketId;
    detachIndexedSocket(nsp, prev);
    nsp.sockets.get(prev)?.disconnect(true);
  }

  const currentIndex = getSocketIndex(socket.id);
  if (currentIndex && (currentIndex.roomCode !== room.code || currentIndex.playerId !== playerId)) {
    detachIndexedSocket(nsp, socket.id);
  }

  player.socketId = socket.id;
  markPlayerConnected(Object.values(room.players), player);
  setSocketIndex(socket.id, room.code, player.id);
  clearRoomCleanup(room.code);
  socket.join(room.code);
}

export function registerFlip7(io: Server, namespace = '/g/flip7'): void {
  const gameId = 'flip7';
  const nsp = io.of(namespace);
  const gameLogger = createComponentLogger('game-server', { gameId, namespace });
  const socketEventDebugEnabled = readLoggingConfig().socketEvents;

  nsp.use((socket, next) => {
    const auth = socket.handshake.auth || {};
    socket.data.sessionId = auth.sessionId;
    socket.data.playerId = auth.playerId;
    socket.data.joinToken = auth.joinToken || auth.token;
    next();
  });

  /** After finalizeRound, decide whether to continue or end the game. */
  function advanceAfterRound(roomCode: string): void {
    const room = getRoom(roomCode);
    if (!room) return;

    const winners = computeWinners(room);
    if (winners.length === 1) {
      transitionToEnded(room, winners);
      broadcastRoom(nsp, room);
      gameLogger.info({ roomCode, winnerIds: winners }, 'flip7 game ended — winner determined');
      scheduleRoomCleanup(roomCode, ROOM_ENDED_CLEANUP_MS);
      return;
    }

    // No clear winner yet (0 = nobody reached target, 2+ = tie) — play another round
    transitionToRoundEnd(room);
    broadcastRoom(nsp, room);

    setTimeout(() => {
      const r = getRoom(roomCode);
      if (!r || r.phase !== 'roundEnd') return;
      transitionToPlaying(r);
      startRound(r);
      settleRound(r);
      gameLogger.info(
        { roomCode, roundNumber: r.currentRound?.roundNumber },
        'flip7 new round started'
      );
    }, ROUND_END_DISPLAY_MS);
  }

  function flushResolvedActions(room: Room): void {
    let resolved = popResolvedAction(room.code);
    while (resolved) {
      broadcastActionResolved(nsp, room, resolved);
      resolved = popResolvedAction(room.code);
    }
  }

  /**
   * Common tail of every round mutation: play for disconnected players so the
   * turn never waits on someone who left, announce resolved actions before the
   * new state, then advance the match if the round ended.
   */
  function settleRound(room: Room): void {
    autoPlayDisconnectedPlayers(room);
    flushResolvedActions(room);
    broadcastRoom(nsp, room);
    if (room.currentRound?.roundEndReason) advanceAfterRound(room.code);
  }

  const absentPlayerRecheck = createAbsentPlayerRecheck((err) =>
    gameLogger.error({ err: toLoggableError(err) }, 'absent player recheck failed')
  );

  /** Play on without players who dropped and did not come back in time. */
  function scheduleAbsentPlayerRecheck(room: Room): void {
    absentPlayerRecheck.schedule(room.code, () => {
      if (getRoom(room.code) === room && room.phase === 'playing') settleRound(room);
    });
  }

  nsp.on('connection', (socket: Flip7Socket) => {
    const socketLogger = createSocketLogger(gameLogger, socket);
    attachSocketEventDebugLogging(socket, socketLogger, socketEventDebugEnabled);
    socketLogger.debug('flip7 client connected');
    recordNamespaceConnection({ namespace, gameId }, nsp);

    // ── autoJoinRoom ──────────────────────────────────────────────────────────
    socket.on('autoJoinRoom', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'autoJoinRoom', gameId);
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
        const authorization = authorizePartyJoin(gameId, sessionId, stablePlayerId, joinToken);
        if (!authorization.ok) {
          socketLogger.warn(
            { sessionId, playerId: stablePlayerId, reason: authorization.reason },
            'autoJoinRoom rejected: unauthorized flip7 party member'
          );
          return respond({ ok: false, error: authorization.error });
        }

        const authorizedPlayerId = authorization.member.playerId;
        const name = authorization.member.name;

        const roomCode = getSessionRoom(sessionId);
        const existingRoom = roomCode ? getRoom(roomCode) : undefined;

        if (existingRoom) {
          const reconnectPlayerId = authorizedPlayerId;

          if (existingRoom.players[reconnectPlayerId]) {
            const player = existingRoom.players[reconnectPlayerId];
            bindPlayerToSocket(nsp, socket, existingRoom, reconnectPlayerId);
            syncRoomHostAfterJoin(
              existingRoom,
              authorization.hostPlayerId,
              !authorization.hostConnected
            );
            broadcastRoom(nsp, existingRoom);
            scheduleAbsentPlayerRecheck(existingRoom);
            socketLogger.info(
              { roomCode: existingRoom.code, playerId: player.id, sessionId, resumed: true },
              'player rejoined flip7 room'
            );
            return respond({
              ok: true,
              roomCode: existingRoom.code,
              playerId: player.id,
              resumeToken: player.resumeToken,
            });
          }

          const nameExists = Object.values(existingRoom.players).some(
            (p) => p.name.toLowerCase() === name.toLowerCase()
          );
          if (nameExists) return respond({ ok: false, error: 'Name already taken' });
          if (existingRoom.phase !== 'lobby') {
            return respond({ ok: false, error: 'Game already started' });
          }

          const player = createPlayer(name, false, authorizedPlayerId);
          player.socketId = socket.id;
          existingRoom.players[player.id] = player;
          bindPlayerToSocket(nsp, socket, existingRoom, player.id);
          syncRoomHostAfterJoin(
            existingRoom,
            authorization.hostPlayerId,
            !authorization.hostConnected
          );
          broadcastRoom(nsp, existingRoom);
          socketLogger.info(
            { roomCode: existingRoom.code, playerId: player.id, sessionId, resumed: false },
            'player joined existing flip7 room'
          );
          return respond({
            ok: true,
            roomCode: existingRoom.code,
            playerId: player.id,
            resumeToken: player.resumeToken,
          });
        }

        // Create a new room
        const { room, hostId, resumeToken } = createRoom(name, socket.id, authorizedPlayerId);
        setSessionToRoom(sessionId, room.code);
        clearRoomCleanup(room.code);
        socket.join(room.code);
        syncRoomHostAfterJoin(room, authorization.hostPlayerId, !authorization.hostConnected);
        broadcastRoom(nsp, room);
        socketLogger.info(
          { roomCode: room.code, playerId: hostId, sessionId },
          'created flip7 room'
        );
        respond({ ok: true, roomCode: room.code, playerId: hostId, resumeToken });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'autoJoinRoom failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    // ── startGame ─────────────────────────────────────────────────────────────
    socket.on('startGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'startGame', gameId);
      const respond = instrumentation.wrapCallback(cb);
      try {
        const room = getRoom(data.roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (!verifyIsHost(socket, room)) {
          socketLogger.warn(
            { roomCode: data.roomCode },
            'startGame rejected: actor is not flip7 host'
          );
          return respond({ ok: false, error: 'Only host can start' });
        }
        if (room.phase !== 'lobby') {
          return respond({ ok: false, error: 'Game already started' });
        }

        const connectedPlayers = Object.values(room.players).filter((p) => p.connected);
        if (connectedPlayers.length < MIN_PLAYERS) {
          return respond({ ok: false, error: `Need at least ${MIN_PLAYERS} players` });
        }

        transitionToPlaying(room);
        startRound(room);
        settleRound(room);
        socketLogger.info(
          {
            roomCode: room.code,
            hostPlayerId: room.hostId,
            connectedPlayers: connectedPlayers.length,
          },
          'started flip7 game'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'startGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    // ── setTargetScore ────────────────────────────────────────────────────────
    socket.on('setTargetScore', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(
        namespace,
        'setTargetScore',
        gameId
      );
      const respond = instrumentation.wrapCallback(cb);
      try {
        const roomCode = readString(data?.roomCode);
        const targetScore = readFiniteNumber(data?.targetScore);
        if (!roomCode || targetScore === undefined) {
          return respond({ ok: false, error: 'Invalid request' });
        }
        const room = getRoom(roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (!verifyIsHost(socket, room)) {
          return respond({ ok: false, error: 'Only host can change the target score' });
        }
        if (room.phase !== 'lobby') {
          return respond({ ok: false, error: `Cannot change target score in phase ${room.phase}` });
        }
        const valid =
          Number.isInteger(targetScore) &&
          targetScore >= MIN_TARGET_SCORE &&
          targetScore <= MAX_TARGET_SCORE &&
          targetScore % TARGET_SCORE_STEP === 0;
        if (!valid) {
          return respond({
            ok: false,
            error: `Target score must be a multiple of ${TARGET_SCORE_STEP} between ${MIN_TARGET_SCORE} and ${MAX_TARGET_SCORE}`,
          });
        }

        room.targetScore = targetScore;
        broadcastRoom(nsp, room);
        socketLogger.info({ roomCode: room.code, targetScore }, 'flip7 target score changed');
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'setTargetScore failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    // ── hit ───────────────────────────────────────────────────────────────────
    socket.on('hit', (data) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'hit', gameId);
      try {
        if (!gameplayRateLimit.check(socket.id)) return instrumentation.finishRejected();
        const room = getRoom(data.roomCode);
        if (!room || room.phase !== 'playing') return instrumentation.finishRejected();
        const playerId = verifyPlayerInRoom(socket, data.roomCode);
        if (!playerId) return instrumentation.finishRejected();

        try {
          playerHit(room, playerId);
        } catch (err) {
          socketLogger.error(
            { err: toLoggableError(err), roomCode: data.roomCode, playerId, event: 'hit' },
            'flip7 hit threw — broadcasting current room state'
          );
          broadcastRoom(nsp, room);
          instrumentation.finishError();
          return;
        }

        settleRound(room);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'hit failed unexpectedly');
      }
    });

    // ── stay ──────────────────────────────────────────────────────────────────
    socket.on('stay', (data) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'stay', gameId);
      try {
        if (!gameplayRateLimit.check(socket.id)) return instrumentation.finishRejected();
        const room = getRoom(data.roomCode);
        if (!room || room.phase !== 'playing') return instrumentation.finishRejected();
        const playerId = verifyPlayerInRoom(socket, data.roomCode);
        if (!playerId) return instrumentation.finishRejected();

        try {
          playerStay(room, playerId);
        } catch (err) {
          socketLogger.error(
            { err: toLoggableError(err), roomCode: data.roomCode, playerId, event: 'stay' },
            'flip7 stay threw — broadcasting current room state'
          );
          broadcastRoom(nsp, room);
          instrumentation.finishError();
          return;
        }

        settleRound(room);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'stay failed unexpectedly');
      }
    });

    // ── chooseActionTarget ────────────────────────────────────────────────────
    socket.on('chooseActionTarget', (data) => {
      const instrumentation = startSocketHandlerInstrumentation(
        namespace,
        'chooseActionTarget',
        gameId
      );
      try {
        if (!gameplayRateLimit.check(socket.id)) return instrumentation.finishRejected();
        const room = getRoom(data.roomCode);
        if (!room || room.phase !== 'playing') return instrumentation.finishRejected();
        const playerId = verifyPlayerInRoom(socket, data.roomCode);
        if (!playerId) return instrumentation.finishRejected();

        try {
          chooseActionTarget(room, playerId, data.targetPlayerId);
        } catch (err) {
          socketLogger.error(
            {
              err: toLoggableError(err),
              roomCode: data.roomCode,
              playerId,
              event: 'chooseActionTarget',
            },
            'flip7 chooseActionTarget threw — broadcasting current room state'
          );
          broadcastRoom(nsp, room);
          instrumentation.finishError();
          return;
        }

        settleRound(room);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'chooseActionTarget failed unexpectedly');
      }
    });

    // ── skipWaiting ───────────────────────────────────────────────────────────
    socket.on('skipWaiting', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'skipWaiting', gameId);
      const respond = instrumentation.wrapCallback(cb);
      try {
        const roomCode = readString(data?.roomCode);
        const turnKey = readString(data?.turnKey);
        if (!roomCode || !turnKey) return respond({ ok: false, error: 'Invalid request' });
        const room = getRoom(roomCode);
        if (!room) return respond({ ok: false, error: 'Room not found' });
        if (!verifyIsHost(socket, room)) {
          return respond({ ok: false, error: 'Only host can skip waiting' });
        }
        const error = skipWaiting(room, turnKey);
        if (error) return respond({ ok: false, error });

        settleRound(room);
        socketLogger.info({ roomCode: room.code }, 'flip7 host moved on without waiting');
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'skipWaiting failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    // ── playAgain ─────────────────────────────────────────────────────────────
    socket.on('playAgain', (data) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'playAgain', gameId);
      try {
        const room = getRoom(data.roomCode);
        if (!room || room.phase !== 'ended') return instrumentation.finishRejected();
        if (!verifyIsHost(socket, room)) return instrumentation.finishRejected();

        transitionToLobby(room);
        broadcastRoom(nsp, room);
        socketLogger.info({ roomCode: room.code }, 'flip7 game restarted to lobby');
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'playAgain failed unexpectedly');
      }
    });

    // ── requestState ──────────────────────────────────────────────────────────
    socket.on('requestState', (data) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'requestState', gameId);
      try {
        const room = getRoom(data.roomCode);
        if (!room) return instrumentation.finishRejected();
        const playerId = verifyPlayerInRoom(socket, data.roomCode);
        if (!playerId) return instrumentation.finishRejected();
        sendRoomToPlayer(nsp, room, playerId);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'requestState failed unexpectedly');
      }
    });

    // ── disconnect ────────────────────────────────────────────────────────────
    socket.on('disconnect', (reason) => {
      const instrumentation = startSocketHandlerInstrumentation(namespace, 'disconnect');
      try {
        const index = getSocketIndex(socket.id);
        if (!index) {
          socketLogger.debug({ reason }, 'flip7 client disconnected before room binding');
          recordNamespaceDisconnect({ namespace, gameId }, nsp);
          instrumentation.finishSuccess();
          return;
        }

        const room = getRoom(index.roomCode);
        if (room) {
          const player = room.players[index.playerId];
          if (player) {
            const wasHost = player.isHost;
            markPlayerDisconnected(player);
            player.socketId = null;

            if (wasHost) {
              const remaining = Object.values(room.players);
              const newHost =
                remaining.find((p) => p.id !== index.playerId && p.connected) ??
                remaining.find((p) => p.id !== index.playerId);
              if (newHost) {
                assignHost(room, newHost.id);
              } else {
                room.hostId = null;
              }
            }

            if (room.phase === 'playing') {
              settleRound(room);
            } else {
              broadcastRoom(nsp, room);
            }
            scheduleAbsentPlayerRecheck(room);

            const allDisconnected = Object.values(room.players).every((p) => !p.connected);
            if (allDisconnected) {
              scheduleRoomCleanup(room.code, ROOM_IDLE_TIMEOUT_MS);
              gameLogger.info(
                { roomCode: room.code },
                'scheduled flip7 room cleanup (all disconnected)'
              );
            }
          }
        }

        deleteSocketIndex(socket.id);
        socketLogger.info(
          { reason, roomCode: index.roomCode, playerId: index.playerId },
          'flip7 client disconnected'
        );
        recordNamespaceDisconnect({ namespace, gameId }, nsp);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'flip7 disconnect handling failed');
      }
    });
  });
}
