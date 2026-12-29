import type { Namespace, Server, Socket } from 'socket.io';
import type { Logger } from 'pino';
import { getPartyByActiveMatch } from '../../../../apps/platform/server/party/partyStore';
import type { PartySession } from '../../../../apps/platform/server/party/types';
import {
  authorizePartyJoin,
  normalizeJoinToken,
  normalizeStablePlayerId,
  readArrayIndex,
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
  BoardAck,
  ClientToServerEvents,
  GuessAck,
  ServerToClientEvents,
} from '../../core/src/events';
import type { ServerRoom } from '../../core/src/types';
import { buildRoomView } from './managers/broadcastManager';
import {
  PinselblitzError,
  chooseWord,
  draw,
  nextTurn,
  resumeClock,
  settleRoom,
  skipTurn,
  startGame,
  submitGuess,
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

type PinselblitzSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type PinselblitzNamespace = Namespace<ClientToServerEvents, ServerToClientEvents>;
type JoinResult =
  | { ok: true; roomCode: string; playerId: string; resumeToken: string }
  | { ok: false; error: string };

const GAME_ID = 'pinselblitz';
const INVALID_REQUEST = { ok: false, error: 'Invalid request' } as const;
const ACTION_FAILED = { ok: false, error: 'Action failed' } as const;

const gameplayRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 20 });
/** Clients send about 15 pieces of a stroke per second. */
const drawRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 40 });
/** Fast typing is far slower; this keeps scripts from trying a whole dictionary. */
const guessRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 5 });
/** A whole drawing can take more than 100 KB. */
const boardRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 5 });
type RateLimiter = typeof gameplayRateLimit;
type AnyResult = ActionResult | JoinResult | GuessAck | BoardAck;

/**
 * Words each party has already been offered, so a replay does not repeat them.
 * Entries disappear together with the party.
 */
const seenWordsByParty = new WeakMap<PartySession, Set<string>>();

function getSeenWords(party: PartySession): Set<string> {
  let seen = seenWordsByParty.get(party);
  if (!seen) {
    seen = new Set();
    seenWordsByParty.set(party, seen);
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

function broadcastRoom(nsp: PinselblitzNamespace, room: ServerRoom): void {
  // Emit per player: every view contains that player's own secrets.
  for (const player of room.players) {
    if (!player.socketId || !player.connected) continue;
    const view = buildRoomView(room, player.id);
    nsp.to(player.socketId).emit('roomUpdate', view);
    nsp.to(player.socketId).emit('phaseChange', { phase: view.phase });
  }
}

function registerGameHandlers(
  nsp: PinselblitzNamespace,
  namespace: string,
  gameLogger: Logger
): void {
  /**
   * Moves on if possible, tells everyone and schedules the next check. One timer
   * per room covers the clock, the letter hints and the wait for dropped players.
   */
  function settleAndBroadcast(room: ServerRoom): void {
    const phaseBefore = room.phase;
    const nextCheckMs = settleRoom(room);
    broadcastRoom(nsp, room);
    if (room.phase !== phaseBefore) {
      gameLogger.info(
        { roomCode: room.roomCode, phase: room.phase, currentTurn: room.currentTurn },
        'pinselblitz phase completed'
      );
    }
    scheduleStep(room.roomCode, nextCheckMs, () => {
      try {
        if (getRoomByCode(room.roomCode) === room) settleAndBroadcast(room);
      } catch (err) {
        // An exception in a timer would take the whole process down.
        gameLogger.error({ err, roomCode: room.roomCode }, 'pinselblitz timer failed');
      }
    });
  }

  function dropPlayer(socket: PinselblitzSocket, room: ServerRoom, playerId: string): void {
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

  function bindPlayer(socket: PinselblitzSocket, room: ServerRoom, playerId: string): void {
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
      resumeClock(room);
    }
    player.socketId = socket.id;
    player.connected = true;
    player.disconnectedAt = null;
    socketIndex.set(socket.id, room.roomCode, player.id);
    clearRoomCleanup(room.roomCode);
    socket.join(room.roomCode);
  }

  function joinRoom(socket: PinselblitzSocket, data: unknown, logger: Logger): JoinResult {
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
        'autoJoinRoom rejected: unauthorized pinselblitz party member'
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
        seenWordIds: getSeenWords(authorization.party),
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
      'player joined pinselblitz room'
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

  nsp.on('connection', (socket: PinselblitzSocket) => {
    const socketLogger = createSocketLogger(gameLogger, socket);
    attachSocketEventDebugLogging(socket, socketLogger, readLoggingConfig().socketEvents);
    recordNamespaceConnection({ namespace, gameId: GAME_ID }, nsp);
    socketLogger.debug('pinselblitz client connected');

    /**
     * Wraps a handler with metrics and error handling. Nothing may throw out of
     * a Socket.IO handler: that would end the whole server process.
     */
    function handle(event: string, run: () => AnyResult, cb: unknown) {
      const instrumentation = startSocketHandlerInstrumentation(namespace, event, GAME_ID);
      const respond = instrumentation.wrapCallback(
        typeof cb === 'function' ? (cb as (result: AnyResult) => void) : () => {}
      );
      let result: AnyResult;
      try {
        result = run();
      } catch (err) {
        if (err instanceof PinselblitzError || err instanceof RoomFullError) {
          result = { ok: false, error: err.message };
        } else {
          instrumentation.finishError();
          socketLogger.error({ err, event }, 'unexpected pinselblitz handler failure');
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
      run: (room: ServerRoom, playerId: string, payload: Record<string, unknown>) => AnyResult,
      options: { hostError?: string; rateLimit?: RateLimiter } = {}
    ): void {
      handle(
        event,
        () => {
          if (options.rateLimit && !options.rateLimit.check(socket.id))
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
          const passes = readFiniteNumber(payload.passes);
          const drawSeconds = readFiniteNumber(payload.drawSeconds);
          if (passes === undefined || drawSeconds === undefined) return INVALID_REQUEST;
          updateSettings(room, passes, drawSeconds);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can change settings' }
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
            'pinselblitz game started'
          );
          settleAndBroadcast(room);
          return { ok: true };
        },
        { hostError: 'Only host can start' }
      );
    });

    socket.on('chooseWord', (data: unknown, cb: unknown) => {
      act(
        'chooseWord',
        data,
        cb,
        (room, playerId, payload) => {
          const turn = readFiniteNumber(payload.turn);
          const choice = readArrayIndex(payload.choice);
          if (turn === undefined || choice === undefined) return INVALID_REQUEST;
          chooseWord(room, playerId, turn, choice);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { rateLimit: gameplayRateLimit }
      );
    });

    socket.on('draw', (data: unknown, cb: unknown) => {
      act(
        'draw',
        data,
        cb,
        (room, playerId, payload) => {
          const turn = readFiniteNumber(payload.turn);
          if (turn === undefined) return INVALID_REQUEST;
          const op = draw(room, playerId, turn, payload.op);
          for (const player of room.players) {
            if (player.connected && player.id !== playerId)
              nsp.to(player.socketId).emit('boardOp', { turn, op });
          }
          return { ok: true };
        },
        { rateLimit: drawRateLimit }
      );
    });

    socket.on('getBoard', (data: unknown, cb: unknown) => {
      act(
        'getBoard',
        data,
        cb,
        (room) => ({ ok: true, turn: room.currentTurn, board: room.board }),
        { rateLimit: boardRateLimit }
      );
    });

    socket.on('submitGuess', (data: unknown, cb: unknown) => {
      act(
        'submitGuess',
        data,
        cb,
        (room, playerId, payload) => {
          const turn = readFiniteNumber(payload.turn);
          const text = readString(payload.text);
          if (turn === undefined || text === undefined) return INVALID_REQUEST;
          const result = submitGuess(room, playerId, turn, text);
          settleAndBroadcast(room);
          return { ok: true, result };
        },
        { rateLimit: guessRateLimit }
      );
    });

    for (const [event, run, hostError] of [
      ['skipTurn', skipTurn, 'Only host can skip a turn'],
      ['nextTurn', nextTurn, 'Only host can advance'],
    ] as const) {
      socket.on(event, (data: unknown, cb: unknown) => {
        act(
          event,
          data,
          cb,
          (room, _playerId, payload) => {
            const turn = readFiniteNumber(payload.turn);
            if (turn === undefined) return INVALID_REQUEST;
            run(room, turn);
            settleAndBroadcast(room);
            return { ok: true };
          },
          { hostError }
        );
      });
    }

    socket.on('disconnect', () => {
      recordNamespaceDisconnect({ namespace, gameId: GAME_ID }, nsp);
      const index = socketIndex.get(socket.id);
      const room = index && getRoomByCode(index.roomCode);
      if (index && room) dropPlayer(socket, room, index.playerId);
      socketIndex.delete(socket.id);
      socketLogger.debug('pinselblitz client disconnected');
    });
  });
}

export function registerPinselblitz(io: Server, namespace: string, gameLogger: Logger): void {
  registerGameHandlers(io.of(namespace) as unknown as PinselblitzNamespace, namespace, gameLogger);
}
