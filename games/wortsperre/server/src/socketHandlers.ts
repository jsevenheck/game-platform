import type { Namespace, Server, Socket } from 'socket.io';
import type { Logger } from 'pino';
import { getPartyByActiveMatch } from '../../../../apps/platform/server/party/partyStore';
import type { PartySession } from '../../../../apps/platform/server/party/types';
import {
  authorizePartyJoin,
  normalizeJoinToken,
  normalizeStablePlayerId,
  readFiniteNumber,
  readString,
  restoreHostToFirstConnectedPlayer,
  syncRoomHostAfterJoin,
  syncRoomHostFromParty,
  type GameRoomLike,
} from '../../../../apps/platform/server/party/gameAuth';
import {
  attachSocketEventDebugLogging,
  createSocketLogger,
} from '../../../../apps/platform/server/logging/socketLogger';
import { readLoggingConfig } from '../../../../apps/platform/server/logging/logger';
import { createSocketRateLimiter } from '../../../../apps/platform/server/observability/rateLimit';
import { startSocketHandlerInstrumentation } from '../../../../apps/platform/server/observability/socketHandlerMetrics';
import {
  recordNamespaceConnection,
  recordNamespaceDisconnect,
} from '../../../../apps/platform/server/observability/socketNamespaceMetrics';
import { ROOM_IDLE_TIMEOUT_MS } from '../../core/src/constants';
import type {
  ActionResult,
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../core/src/events';
import type { ServerRoom } from '../../core/src/types';
import { buildRoomView } from './managers/broadcastManager';
import {
  WortsperreError,
  correctCard,
  markCard,
  nextTurn,
  settleRoom,
  shuffleTeams,
  skipExplainer,
  startGame,
  startTurn,
  switchTeam,
  updateSettings,
} from './managers/roundManager';
import { socketIndex } from './models/player';
import {
  RoomFullError,
  attachPlayerToRoom,
  clearRoomCleanup,
  createRoom,
  findPlayer,
  getRoomByCode,
  getRoomBySession,
  scheduleRoomCleanup,
  scheduleStep,
} from './models/room';

type WortsperreSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type WortsperreNamespace = Namespace<ClientToServerEvents, ServerToClientEvents>;
type JoinResult =
  | { ok: true; roomCode: string; playerId: string; resumeToken: string }
  | { ok: false; error: string };

const GAME_ID = 'wortsperre';
const INVALID_REQUEST = { ok: false, error: 'Invalid request' } as const;
const ACTION_FAILED = { ok: false, error: 'Action failed' } as const;

const gameplayRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 20 });

/**
 * Cards each party has already played, so a replay does not repeat them.
 * Entries disappear together with the party.
 */
const seenCardsByParty = new WeakMap<PartySession, Set<string>>();

function getSeenCards(party: PartySession): Set<string> {
  let seen = seenCardsByParty.get(party);
  if (!seen) {
    seen = new Set();
    seenCardsByParty.set(party, seen);
  }
  return seen;
}

function isObjectPayload(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readRequiredString(value: unknown): string | null {
  return readString(value)?.trim() || null;
}

/** Runs a platform host-sync helper on the array-based room and applies the result. */
function withGameRoom(room: ServerRoom, sync: (gameRoom: GameRoomLike) => void): void {
  const gameRoom: GameRoomLike = {
    code: room.roomCode,
    ownerId: room.hostPlayerId,
    hostId: room.hostPlayerId,
    players: Object.fromEntries(
      room.players.map(({ id, connected, isHost }) => [id, { id, connected, isHost }])
    ),
    playerOrder: room.players.map((player) => player.id),
  };
  sync(gameRoom);
  for (const player of room.players) player.isHost = gameRoom.players[player.id]?.isHost ?? false;
  if (gameRoom.hostId) room.hostPlayerId = gameRoom.hostId;
}

function syncHostFromActiveParty(room: ServerRoom): boolean {
  const party = getPartyByActiveMatch(room.matchKey, GAME_ID);
  if (!party) return false;
  withGameRoom(room, (gameRoom) => syncRoomHostFromParty(gameRoom, party.hostPlayerId));
  return true;
}

function broadcastRoom(nsp: WortsperreNamespace, room: ServerRoom): void {
  // Emit per player: every view contains that player's own secrets.
  for (const player of room.players) {
    if (!player.socketId || !player.connected) continue;
    const view = buildRoomView(room, player.id);
    nsp.to(player.socketId).emit('roomUpdate', view);
    nsp.to(player.socketId).emit('phaseChange', { phase: view.phase });
  }
}

function registerGameHandlers(
  nsp: WortsperreNamespace,
  namespace: string,
  gameLogger: Logger
): void {
  /**
   * Moves on if possible, tells everyone and schedules the next check. The turn
   * deadline and the wait for a dropped explainer never overlap, so one timer
   * per room covers both.
   */
  function settleAndBroadcast(room: ServerRoom): void {
    const phaseBefore = room.phase;
    const nextCheckMs = settleRoom(room);
    broadcastRoom(nsp, room);
    if (room.phase !== phaseBefore) {
      gameLogger.info(
        { roomCode: room.roomCode, phase: room.phase, currentTurn: room.currentTurn },
        'wortsperre phase completed'
      );
    }
    scheduleStep(room.roomCode, nextCheckMs, () => {
      try {
        if (getRoomByCode(room.roomCode) === room) settleAndBroadcast(room);
      } catch (err) {
        // An exception in a timer would take the whole process down.
        gameLogger.error({ err, roomCode: room.roomCode }, 'wortsperre timer failed');
      }
    });
  }

  function dropPlayer(socket: WortsperreSocket, room: ServerRoom, playerId: string): void {
    const player = findPlayer(room, playerId);
    if (!player || player.socketId !== socket.id) return;

    player.connected = false;
    player.disconnectedAt = Date.now();
    player.socketId = '';
    socketIndex.delete(socket.id);
    socket.leave(room.roomCode);

    const hostConnected = room.players.some((p) => p.id === room.hostPlayerId && p.connected);
    if (!hostConnected && !syncHostFromActiveParty(room))
      withGameRoom(room, restoreHostToFirstConnectedPlayer);

    settleAndBroadcast(room);
    if (!room.players.some((candidate) => candidate.connected))
      scheduleRoomCleanup(room.roomCode, ROOM_IDLE_TIMEOUT_MS);
  }

  function bindPlayer(socket: WortsperreSocket, room: ServerRoom, playerId: string): void {
    const player = findPlayer(room, playerId);
    if (!player) return;

    if (player.socketId && player.socketId !== socket.id) {
      const previousSocketId = player.socketId;
      socketIndex.delete(previousSocketId);
      nsp.sockets.get(previousSocketId)?.disconnect(true);
    }

    const current = socketIndex.get(socket.id);
    if (current && (current.roomCode !== room.roomCode || current.playerId !== playerId)) {
      const previousRoom = getRoomByCode(current.roomCode);
      if (previousRoom) dropPlayer(socket, previousRoom, current.playerId);
      else socketIndex.delete(socket.id);
    }

    if (!room.players.some((candidate) => candidate.connected)) {
      // Everyone was gone (e.g. all phones locked). Give the others the full
      // grace period from now on instead of skipping whoever returns second.
      for (const other of room.players) other.disconnectedAt = Date.now();
    }
    player.socketId = socket.id;
    player.connected = true;
    player.disconnectedAt = null;
    socketIndex.set(socket.id, room.roomCode, player.id);
    clearRoomCleanup(room.roomCode);
    socket.join(room.roomCode);
  }

  function joinRoom(socket: WortsperreSocket, data: unknown, logger: Logger): JoinResult {
    if (!isObjectPayload(data)) return INVALID_REQUEST;
    const sessionId = readRequiredString(data.sessionId);
    if (!sessionId) return INVALID_REQUEST;

    const requestedPlayerId =
      normalizeStablePlayerId(data.playerId) ?? normalizeStablePlayerId(socket.data.playerId);
    const joinToken = normalizeJoinToken(data.joinToken, socket.data.joinToken);
    const authorization = authorizePartyJoin(GAME_ID, sessionId, requestedPlayerId, joinToken);
    if (!authorization.ok) {
      logger.warn(
        { sessionId, playerId: requestedPlayerId, reason: authorization.reason },
        'autoJoinRoom rejected: unauthorized wortsperre party member'
      );
      return { ok: false, error: authorization.error };
    }

    const { playerId, name } = authorization.member;
    socket.data.sessionId = sessionId;
    socket.data.playerId = playerId;
    socket.data.joinToken = joinToken;

    let room = getRoomBySession(sessionId);
    let player = room && findPlayer(room, playerId);
    const resumed = player !== undefined;
    if (!room) {
      room = createRoom(name, {
        matchKey: sessionId,
        hostPlayerId: playerId,
        locale: authorization.locale,
        seenCardIds: getSeenCards(authorization.party),
      });
      player = room.players[0]!;
    } else if (!player) {
      if (room.phase !== 'lobby') return { ok: false, error: 'Game already started' };
      if (room.players.some((other) => other.name.toLowerCase() === name.toLowerCase()))
        return { ok: false, error: 'Name already taken' };
      player = attachPlayerToRoom(room, name, playerId);
    }

    bindPlayer(socket, room, playerId);
    withGameRoom(room, (gameRoom) =>
      syncRoomHostAfterJoin(gameRoom, authorization.hostPlayerId, !authorization.hostConnected)
    );
    settleAndBroadcast(room);
    logger.info(
      { roomCode: room.roomCode, playerId, sessionId, resumed },
      'player joined wortsperre room'
    );
    return { ok: true, roomCode: room.roomCode, playerId, resumeToken: player.resumeToken };
  }

  nsp.use((socket, next) => {
    const auth = socket.handshake.auth ?? {};
    socket.data.sessionId = auth.sessionId;
    socket.data.playerId = auth.playerId;
    socket.data.joinToken = auth.joinToken ?? auth.token;
    next();
  });

  nsp.on('connection', (socket: WortsperreSocket) => {
    const socketLogger = createSocketLogger(gameLogger, socket);
    attachSocketEventDebugLogging(socket, socketLogger, readLoggingConfig().socketEvents);
    recordNamespaceConnection({ namespace, gameId: GAME_ID }, nsp);
    socketLogger.debug('wortsperre client connected');

    /**
     * Wraps a handler with metrics and error handling. Nothing may throw out of
     * a Socket.IO handler: that would end the whole server process.
     */
    function handle<R extends ActionResult | JoinResult>(event: string, run: () => R, cb: unknown) {
      const instrumentation = startSocketHandlerInstrumentation(namespace, event, GAME_ID);
      const respond = instrumentation.wrapCallback(
        typeof cb === 'function' ? (cb as (result: ActionResult | JoinResult) => void) : () => {}
      );
      let result: ActionResult | JoinResult;
      try {
        result = run();
      } catch (err) {
        if (err instanceof WortsperreError || err instanceof RoomFullError) {
          result = { ok: false, error: err.message };
        } else {
          instrumentation.finishError();
          socketLogger.error({ err, event }, 'unexpected wortsperre handler failure');
          result = ACTION_FAILED;
        }
      }
      respond(result);
    }

    /** Validates the payload, resolves the room and re-checks party membership. */
    function act(
      event: string,
      data: unknown,
      cb: unknown,
      run: (room: ServerRoom, playerId: string, payload: Record<string, unknown>) => ActionResult,
      options: { hostError?: string; rateLimited?: boolean } = {}
    ): void {
      handle(
        event,
        (): ActionResult => {
          if (options.rateLimited && !gameplayRateLimit.check(socket.id))
            return { ok: false, error: 'Too many requests' };
          if (!isObjectPayload(data)) return INVALID_REQUEST;
          const roomCode = readRequiredString(data.roomCode);
          if (!roomCode) return INVALID_REQUEST;
          const room = getRoomByCode(roomCode);
          if (!room) return { ok: false, error: 'Room not found' };
          const player = room.players.find((candidate) => candidate.socketId === socket.id);
          if (!player) return { ok: false, error: 'Not in room' };

          const joinToken = normalizeJoinToken(undefined, socket.data.joinToken);
          if (!authorizePartyJoin(GAME_ID, room.matchKey, player.id, joinToken).ok) {
            dropPlayer(socket, room, player.id);
            return { ok: false, error: 'Not authorized for this match' };
          }
          const previousHostId = room.hostPlayerId;
          syncHostFromActiveParty(room);
          if (previousHostId !== room.hostPlayerId) broadcastRoom(nsp, room);
          if (options.hostError && !player.isHost) return { ok: false, error: options.hostError };
          return run(room, player.id, data);
        },
        cb
      );
    }

    socket.on('autoJoinRoom', (data: unknown, cb: unknown) => {
      handle('autoJoinRoom', () => joinRoom(socket, data, socketLogger), cb);
    });

    socket.on('syncAuthority', (data: unknown, cb: unknown) => {
      act('syncAuthority', data, cb, (room) => {
        broadcastRoom(nsp, room);
        return { ok: true };
      });
    });

    socket.on('updateSettings', (data: unknown, cb: unknown) => {
      act(
        'updateSettings',
        data,
        cb,
        (room, _playerId, payload) => {
          const rounds = readFiniteNumber(payload.rounds);
          const turnSeconds = readFiniteNumber(payload.turnSeconds);
          if (rounds === undefined || turnSeconds === undefined) return INVALID_REQUEST;
          updateSettings(room, rounds, turnSeconds);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can change settings' }
      );
    });

    socket.on('switchTeam', (data: unknown, cb: unknown) => {
      act(
        'switchTeam',
        data,
        cb,
        (room, playerId, payload) => {
          const team = readString(payload.team);
          if (!team) return INVALID_REQUEST;
          switchTeam(room, playerId, team);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { rateLimited: true }
      );
    });

    socket.on('shuffleTeams', (data: unknown, cb: unknown) => {
      act(
        'shuffleTeams',
        data,
        cb,
        (room) => {
          shuffleTeams(room);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can shuffle the teams' }
      );
    });

    socket.on('startGame', (data: unknown, cb: unknown) => {
      act(
        'startGame',
        data,
        cb,
        (room, playerId) => {
          startGame(room);
          socketLogger.info(
            { roomCode: room.roomCode, hostPlayerId: playerId, totalTurns: room.totalTurns },
            'wortsperre game started'
          );
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can start' }
      );
    });

    socket.on('startTurn', (data: unknown, cb: unknown) => {
      act(
        'startTurn',
        data,
        cb,
        (room, playerId, payload) => {
          const turn = readFiniteNumber(payload.turn);
          if (turn === undefined) return INVALID_REQUEST;
          startTurn(room, playerId, turn);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { rateLimited: true }
      );
    });

    socket.on('markCard', (data: unknown, cb: unknown) => {
      act(
        'markCard',
        data,
        cb,
        (room, playerId, payload) => {
          const cardId = readString(payload.cardId);
          const outcome = readString(payload.outcome);
          if (!cardId || !outcome) return INVALID_REQUEST;
          markCard(room, playerId, cardId, outcome);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { rateLimited: true }
      );
    });

    socket.on('correctCard', (data: unknown, cb: unknown) => {
      act(
        'correctCard',
        data,
        cb,
        (room, _playerId, payload) => {
          const cardId = readString(payload.cardId);
          const outcome = readString(payload.outcome);
          if (!cardId || !outcome) return INVALID_REQUEST;
          correctCard(room, cardId, outcome);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can correct a card' }
      );
    });

    socket.on('skipExplainer', (data: unknown, cb: unknown) => {
      act(
        'skipExplainer',
        data,
        cb,
        (room, _playerId, payload) => {
          const turn = readFiniteNumber(payload.turn);
          const explainerId = readString(payload.explainerId);
          if (turn === undefined || !explainerId) return INVALID_REQUEST;
          skipExplainer(room, turn, explainerId);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can skip the explainer' }
      );
    });

    socket.on('nextTurn', (data: unknown, cb: unknown) => {
      act(
        'nextTurn',
        data,
        cb,
        (room) => {
          nextTurn(room);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can advance' }
      );
    });

    socket.on('disconnect', () => {
      recordNamespaceDisconnect({ namespace, gameId: GAME_ID }, nsp);
      const index = socketIndex.get(socket.id);
      const room = index && getRoomByCode(index.roomCode);
      if (index && room) dropPlayer(socket, room, index.playerId);
      socketIndex.delete(socket.id);
      socketLogger.debug('wortsperre client disconnected');
    });
  });
}

export function registerWortsperre(io: Server, namespace: string, gameLogger: Logger): void {
  registerGameHandlers(io.of(namespace) as unknown as WortsperreNamespace, namespace, gameLogger);
}
