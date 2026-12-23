import type { Namespace, Server, Socket } from 'socket.io';
import type { Logger } from 'pino';
import { getPartyByActiveMatch } from '../../../../apps/platform/server/party/partyStore';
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
  ChainResult,
  ClientToServerEvents,
  ServerToClientEvents,
} from '../../core/src/events';
import type { ServerRoom } from '../../core/src/types';
import { buildChain, buildRoomView } from './managers/broadcastManager';
import {
  KrakelpostError,
  revealNext,
  settleRoom,
  startGame,
  submitDrawing,
  submitText,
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
  scheduleStepCheck,
} from './models/room';

type KrakelpostSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type KrakelpostNamespace = Namespace<ClientToServerEvents, ServerToClientEvents>;
type JoinResult =
  | { ok: true; roomCode: string; playerId: string; resumeToken: string }
  | { ok: false; error: string };

const GAME_ID = 'krakelpost';
const INVALID_REQUEST = { ok: false, error: 'Invalid request' } as const;
const ACTION_FAILED = { ok: false, error: 'Action failed' } as const;

/** For sheets and whole chains: a drawing can take tens of kilobytes. */
const sheetRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 5 });
/** For turning over sheets: small requests, and a host may click quickly. */
const revealRateLimit = createSocketRateLimiter({ windowMs: 1_000, max: 20 });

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

function broadcastRoom(nsp: KrakelpostNamespace, room: ServerRoom): void {
  // Emit per player: every view contains that player's own secrets.
  for (const player of room.players) {
    if (!player.socketId || !player.connected) continue;
    const view = buildRoomView(room, player.id);
    nsp.to(player.socketId).emit('roomUpdate', view);
    nsp.to(player.socketId).emit('phaseChange', { phase: view.phase });
  }
}

function registerGameHandlers(
  nsp: KrakelpostNamespace,
  namespace: string,
  gameLogger: Logger
): void {
  /**
   * Ends finished steps, tells everyone, and comes back when the time is up or
   * a dropped player has been away for too long. Both depend on each other, so
   * one timer covers them instead of the shared `createAbsentPlayerRecheck`.
   */
  function settleAndBroadcast(room: ServerRoom): void {
    const { phase, step } = room;
    const recheckInMs = settleRoom(room);
    broadcastRoom(nsp, room);
    if (room.phase !== phase || room.step !== step) {
      gameLogger.info(
        { roomCode: room.roomCode, phase: room.phase, step: room.step },
        'krakelpost step completed'
      );
    }
    scheduleStepCheck(room.roomCode, recheckInMs, () => {
      try {
        if (getRoomByCode(room.roomCode) === room) settleAndBroadcast(room);
      } catch (err) {
        // An exception in a timer would take the whole process down.
        gameLogger.error({ err }, 'krakelpost step check failed');
      }
    });
  }

  function dropPlayer(socket: KrakelpostSocket, room: ServerRoom, playerId: string): void {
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

  function bindPlayer(socket: KrakelpostSocket, room: ServerRoom, playerId: string): void {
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

  function joinRoom(socket: KrakelpostSocket, data: unknown, logger: Logger): JoinResult {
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
        'autoJoinRoom rejected: unauthorized krakelpost party member'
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
    if (room && player) {
      const resumeToken = readString(data.resumeToken);
      if (!resumeToken) return { ok: false, error: 'Resume token required' };
      if (resumeToken !== player.resumeToken) return { ok: false, error: 'Invalid resume token' };
    } else if (room) {
      if (room.phase !== 'lobby') return { ok: false, error: 'Game already started' };
      if (room.players.some((other) => other.name.toLowerCase() === name.toLowerCase()))
        return { ok: false, error: 'Name already taken' };
      player = attachPlayerToRoom(room, name, playerId);
    } else {
      room = createRoom(name, {
        matchKey: sessionId,
        hostPlayerId: playerId,
        locale: authorization.locale,
      });
      player = room.players[0]!;
    }

    bindPlayer(socket, room, playerId);
    withGameRoom(room, (gameRoom) =>
      syncRoomHostAfterJoin(gameRoom, authorization.hostPlayerId, !authorization.hostConnected)
    );
    settleAndBroadcast(room);
    logger.info(
      { roomCode: room.roomCode, playerId, sessionId, resumed },
      'player joined krakelpost room'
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

  nsp.on('connection', (socket: KrakelpostSocket) => {
    const socketLogger = createSocketLogger(gameLogger, socket);
    attachSocketEventDebugLogging(socket, socketLogger, readLoggingConfig().socketEvents);
    recordNamespaceConnection({ namespace, gameId: GAME_ID }, nsp);
    socketLogger.debug('krakelpost client connected');

    /**
     * Wraps a handler with metrics and error handling. Nothing may throw out of
     * a Socket.IO handler: that would end the whole server process.
     */
    function handle<R extends ActionResult | JoinResult | ChainResult>(
      event: string,
      run: () => R,
      cb: unknown
    ) {
      const instrumentation = startSocketHandlerInstrumentation(namespace, event, GAME_ID);
      const respond = instrumentation.wrapCallback(
        typeof cb === 'function'
          ? (cb as (result: ActionResult | JoinResult | ChainResult) => void)
          : () => {}
      );
      let result: ActionResult | JoinResult | ChainResult;
      try {
        result = run();
      } catch (err) {
        if (err instanceof KrakelpostError || err instanceof RoomFullError) {
          result = { ok: false, error: err.message };
        } else {
          instrumentation.finishError();
          socketLogger.error({ err, event }, 'unexpected krakelpost handler failure');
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
      run: (
        room: ServerRoom,
        playerId: string,
        payload: Record<string, unknown>
      ) => ActionResult | ChainResult,
      options: { hostError?: string; rateLimit?: typeof sheetRateLimit } = {}
    ): void {
      handle(
        event,
        (): ActionResult | ChainResult => {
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
          const chainLength = readFiniteNumber(payload.chainLength);
          const drawSeconds = readFiniteNumber(payload.drawSeconds);
          if (chainLength === undefined || drawSeconds === undefined) return INVALID_REQUEST;
          updateSettings(room, { chainLength, drawSeconds });
          broadcastRoom(nsp, room);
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
          settleAndBroadcast(room);
          socketLogger.info(
            {
              roomCode: room.roomCode,
              hostPlayerId: playerId,
              players: room.order.length,
              totalSteps: room.totalSteps,
            },
            'krakelpost game started'
          );
          return { ok: true };
        },
        { hostError: 'Only host can start' }
      );
    });

    socket.on('submitText', (data: unknown, cb: unknown) => {
      act(
        'submitText',
        data,
        cb,
        (room, playerId, payload) => {
          const step = readFiniteNumber(payload.step);
          if (step === undefined) return INVALID_REQUEST;
          submitText(room, playerId, step, payload.text);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { rateLimit: sheetRateLimit }
      );
    });

    socket.on('submitDrawing', (data: unknown, cb: unknown) => {
      act(
        'submitDrawing',
        data,
        cb,
        (room, playerId, payload) => {
          const step = readFiniteNumber(payload.step);
          if (step === undefined) return INVALID_REQUEST;
          submitDrawing(room, playerId, step, payload.strokes);
          settleAndBroadcast(room);
          return { ok: true };
        },
        { rateLimit: sheetRateLimit }
      );
    });

    socket.on('revealNext', (data: unknown, cb: unknown) => {
      act(
        'revealNext',
        data,
        cb,
        (room, _playerId, payload) => {
          const chainIndex = readFiniteNumber(payload.chainIndex);
          const shown = readFiniteNumber(payload.shown);
          if (chainIndex === undefined || shown === undefined) return INVALID_REQUEST;
          revealNext(room, chainIndex, shown);
          broadcastRoom(nsp, room);
          if (room.phase === 'ended')
            socketLogger.info({ roomCode: room.roomCode }, 'krakelpost game ended');
          return { ok: true };
        },
        { hostError: 'Only host can advance', rateLimit: revealRateLimit }
      );
    });

    socket.on('getChain', (data: unknown, cb: unknown) => {
      act(
        'getChain',
        data,
        cb,
        (room, _playerId, payload) => {
          const chainIndex = readFiniteNumber(payload.chainIndex);
          if (chainIndex === undefined) return INVALID_REQUEST;
          return { ok: true, sheets: buildChain(room, chainIndex) };
        },
        { rateLimit: sheetRateLimit }
      );
    });

    socket.on('disconnect', () => {
      recordNamespaceDisconnect({ namespace, gameId: GAME_ID }, nsp);
      const index = socketIndex.get(socket.id);
      const room = index && getRoomByCode(index.roomCode);
      if (index && room) dropPlayer(socket, room, index.playerId);
      socketIndex.delete(socket.id);
      socketLogger.debug('krakelpost client disconnected');
    });
  });
}

export function registerKrakelpost(io: Server, namespace: string, gameLogger: Logger): void {
  registerGameHandlers(io.of(namespace) as unknown as KrakelpostNamespace, namespace, gameLogger);
}
