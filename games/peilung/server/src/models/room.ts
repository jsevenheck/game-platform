import { DEFAULT_PASSES, MAX_PLAYERS } from '../../../core/src/constants';
import type { ServerPlayer, ServerRoom } from '../../../core/src/types';
import { createPlayer, socketIndex } from './player';

const roomsByCode = new Map<string, ServerRoom>();
const codeBySession = new Map<string, string>();
const cleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

export class RoomFullError extends Error {
  constructor() {
    super('Room is full');
    this.name = 'RoomFullError';
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code: string;
  do {
    code = Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join(
      ''
    );
  } while (roomsByCode.has(code));
  return code;
}

export interface CreateRoomOptions {
  matchKey: string;
  hostPlayerId: string;
  /** Content language for the scales (defaults to English). */
  locale?: 'en' | 'de';
  seenScaleIds?: Set<string>;
}

export function createRoom(hostName: string, options: CreateRoomOptions): ServerRoom {
  if (codeBySession.has(options.matchKey)) throw new Error('Session already has a room');
  const host = createPlayer(hostName, true, options.hostPlayerId);
  const room: ServerRoom = {
    roomCode: generateRoomCode(),
    matchKey: options.matchKey,
    hostPlayerId: host.id,
    phase: 'lobby',
    mode: 'coop',
    passes: DEFAULT_PASSES,
    currentRound: 0,
    totalRounds: 0,
    turnOrder: [],
    scale: null,
    scaleSwapped: false,
    target: 0,
    clue: null,
    seenScaleIds: options.seenScaleIds ?? new Set(),
    locale: options.locale ?? 'en',
    players: [host],
    guesses: new Map(),
    scores: new Map([[host.id, 0]]),
    team: { points: 0, max: 0 },
    turnResult: null,
  };
  roomsByCode.set(room.roomCode, room);
  codeBySession.set(room.matchKey, room.roomCode);
  return room;
}

export function getRoomByCode(roomCode: string): ServerRoom | undefined {
  return roomsByCode.get(roomCode);
}

export function getRoomBySession(sessionId: string): ServerRoom | undefined {
  const code = codeBySession.get(sessionId);
  return code ? roomsByCode.get(code) : undefined;
}

export interface RoomStoreSnapshot {
  roomCount: number;
  connectedPlayers: number;
}

/** Room and player counts for the Prometheus gauges. */
export function getRoomSnapshot(): RoomStoreSnapshot {
  let connectedPlayers = 0;
  for (const room of roomsByCode.values()) {
    connectedPlayers += room.players.filter((player) => player.connected).length;
  }
  return { roomCount: roomsByCode.size, connectedPlayers };
}

export function attachPlayerToRoom(room: ServerRoom, name: string, playerId: string): ServerPlayer {
  if (room.players.length >= MAX_PLAYERS) throw new RoomFullError();
  const player = createPlayer(name, false, playerId);
  room.players.push(player);
  room.scores.set(player.id, 0);
  return player;
}

export function findPlayer(room: ServerRoom, playerId: string): ServerPlayer | undefined {
  return room.players.find((player) => player.id === playerId);
}

export function deleteRoomByCode(roomCode: string): void {
  const room = roomsByCode.get(roomCode);
  if (!room) return;
  codeBySession.delete(room.matchKey);
  clearRoomCleanup(roomCode);
  socketIndex.deleteForRoom(roomCode);
  roomsByCode.delete(roomCode);
}

export function clearRoomCleanup(roomCode: string): void {
  const timer = cleanupTimers.get(roomCode);
  if (timer) clearTimeout(timer);
  cleanupTimers.delete(roomCode);
}

export function scheduleRoomCleanup(roomCode: string, delayMs: number): void {
  clearRoomCleanup(roomCode);
  const timer = setTimeout(() => {
    cleanupTimers.delete(roomCode);
    deleteRoomByCode(roomCode);
  }, delayMs);
  timer.unref?.();
  cleanupTimers.set(roomCode, timer);
}

/** Test-only: reset all in-memory rooms and socket bindings. */
export function __resetRoomStoreForTests(): void {
  for (const roomCode of [...roomsByCode.keys()]) deleteRoomByCode(roomCode);
}
