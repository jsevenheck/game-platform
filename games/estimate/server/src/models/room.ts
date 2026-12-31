import { DEFAULT_TOTAL_ROUNDS, MAX_PLAYERS, MIN_PLAYERS } from '../../../core/src/constants';
import type { Phase, ServerRoom } from '../../../core/src/types';
import { __resetSocketIndexForTests, clearSocketIndexesForRoom, createPlayer } from './player';

const roomsByCode = new Map<string, ServerRoom>();
const codeBySession = new Map<string, string>();
const roomCleanupTimers = new Map<string, ReturnType<typeof setTimeout>>();

/** Thrown by room mutations when capacity is exceeded. Public for tests. */
export class RoomFullError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RoomFullError';
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // omit I, O, 0, 1 to reduce confusion
  let code: string;
  do {
    code = '';
    for (let i = 0; i < 4; i += 1) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
  } while (roomsByCode.has(code));
  return code;
}

export interface CreateRoomOptions {
  matchKey: string;
  totalRounds?: number;
  /**
   * Optional explicit host player id. When provided, the auto-generated host
   * player is created with this id instead of a fresh nanoid. This lets the
   * socket handler bind the room to the platform's authoritative playerId so
   * reconnects and host-sync work without an extra rename.
   */
  hostPlayerId?: string;
  /** Content language for the question deck (defaults to English). */
  locale?: 'en' | 'de';
  /** Question ids the party has already played; shared across its matches. */
  seenQuestionIds?: Set<string>;
}

export function createRoom(hostName: string, opts: CreateRoomOptions): ServerRoom {
  if (codeBySession.has(opts.matchKey)) {
    throw new Error(`Session ${opts.matchKey} already has a room`);
  }
  const code = generateRoomCode();
  const host = createPlayer(hostName, true, opts.hostPlayerId);
  const room: ServerRoom = {
    roomCode: code,
    matchKey: opts.matchKey,
    hostPlayerId: host.id,
    phase: 'lobby' as Phase,
    currentRound: 0,
    totalRounds: opts.totalRounds ?? DEFAULT_TOTAL_ROUNDS,
    scoring: 'closest',
    question: null,
    questionDeck: [],
    locale: opts.locale ?? 'en',
    seenQuestionIds: opts.seenQuestionIds ?? new Set(),
    waitingSkipped: false,
    players: [host],
    guesses: new Map(),
    scores: new Map(),
    displayRange: null,
  };
  roomsByCode.set(code, room);
  codeBySession.set(opts.matchKey, code);
  return room;
}

export function getRoomByCode(roomCode: string): ServerRoom | undefined {
  return roomsByCode.get(roomCode);
}

export function getRoomBySession(sessionId: string): ServerRoom | undefined {
  const code = codeBySession.get(sessionId);
  if (!code) return undefined;
  return roomsByCode.get(code);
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

export function attachPlayerToRoom(
  room: ServerRoom,
  playerName: string,
  playerId?: string
): {
  playerId: string;
  resumeToken: string;
} {
  if (room.players.length >= MAX_PLAYERS) {
    throw new RoomFullError(`Room ${room.roomCode} is full (max ${MAX_PLAYERS} players)`);
  }
  const player = createPlayer(playerName, false, playerId);
  room.players.push(player);
  room.scores.set(player.id, 0);
  return { playerId: player.id, resumeToken: player.resumeToken };
}

export function detachPlayerFromRoom(room: ServerRoom, playerId: string): void {
  // Detach by id — used when the platform reports a player has left the
  // party (we should also drop their score so the scoreboard stays clean).
  room.players = room.players.filter((p) => p.id !== playerId);
  room.guesses.delete(playerId);
  room.scores.delete(playerId);
}

export function findPlayer(room: ServerRoom, playerId: string) {
  return room.players.find((p) => p.id === playerId);
}

export function deleteRoomByCode(roomCode: string): void {
  const room = roomsByCode.get(roomCode);
  if (!room) return;
  codeBySession.delete(room.matchKey);
  clearRoomCleanup(roomCode);
  clearSocketIndexesForRoom(roomCode);
  roomsByCode.delete(roomCode);
}

export function clearRoomCleanup(roomCode: string): void {
  const timer = roomCleanupTimers.get(roomCode);
  if (!timer) return;
  clearTimeout(timer);
  roomCleanupTimers.delete(roomCode);
}

export function scheduleRoomCleanup(roomCode: string, delayMs: number): void {
  clearRoomCleanup(roomCode);
  const timer = setTimeout(() => {
    roomCleanupTimers.delete(roomCode);
    deleteRoomByCode(roomCode);
  }, delayMs);
  timer.unref?.();
  roomCleanupTimers.set(roomCode, timer);
}

export function getMinPlayers(): number {
  return MIN_PLAYERS;
}

export function getMaxPlayers(): number {
  return MAX_PLAYERS;
}

/** Test-only: reset all in-memory state. */
export function __resetRoomStoreForTests(): void {
  for (const timer of roomCleanupTimers.values()) clearTimeout(timer);
  roomCleanupTimers.clear();
  roomsByCode.clear();
  codeBySession.clear();
  __resetSocketIndexForTests();
}

/** Test-only: list all rooms (for socket disconnect lookups). */
export function __listRoomsForTests(): ServerRoom[] {
  return Array.from(roomsByCode.values());
}
