/**
 * Shared party-authorization and host-sync helpers for game server modules.
 *
 * Every game's `autoJoinRoom` handler MUST validate the platform `joinToken`
 * against the party store and derive host identity from `party.hostPlayerId`
 * rather than trusting client-supplied `isHost` flags. This module centralizes
 * that contract so all games behave consistently (Scout was the original
 * reference implementation).
 *
 * @see CLAUDE.md — "autoJoinRoom socket event — … validates the platform
 *   joinToken, and syncs host identity from party state"
 */

import { getPartyByActiveMatch } from './partyStore';
import {
  normalizeMatchLocale,
  type MatchLocale,
  type PartyMember,
  type PartySession,
} from './types';

/**
 * Minimal structural view of a game room that the host-sync helpers need.
 * Every game's `Room` type satisfies this via TypeScript structural typing:
 * it requires `code`, `ownerId`, `hostId`, and a `players` record whose values
 * expose `id`, `connected` and `isHost`. Games that maintain an explicit
 * `playerOrder` array (Scout) get deterministic fallback-host selection; games
 * without it fall back to `Object.keys(room.players)`.
 */
export interface GameRoomLike {
  code: string;
  ownerId: string | null;
  hostId: string | null;
  players: Record<string, { id: string; connected: boolean; isHost: boolean }>;
  /** Optional explicit turn/order list (e.g. Scout's `playerOrder`). */
  playerOrder?: string[];
}

export interface AuthorizePartyJoinSuccess {
  ok: true;
  /** The party member that authorized the join — use its `playerId`/`name`. */
  member: PartyMember;
  /** The full party session (rarely needed directly). */
  party: PartySession;
  /** Authoritative platform host player id for host-sync. */
  hostPlayerId: string;
  /** Whether the platform host is currently connected to the party. */
  hostConnected: boolean;
  /** Whether the joining player IS the platform host. */
  isHost: boolean;
  /** Content language of this match (the host's UI language at launch). */
  locale: MatchLocale;
}

export interface AuthorizePartyJoinFailure {
  ok: false;
  error: string;
  reason: 'missing_player_id' | 'match_not_found' | 'member_not_found' | 'invalid_join_token';
}

export type AuthorizePartyJoinResult = AuthorizePartyJoinSuccess | AuthorizePartyJoinFailure;

/**
 * Validate that a game-join request is backed by an active platform party
 * match and that the supplied `joinToken` matches the party member's
 * `resumeToken`. On success, returns the authoritative member identity and
 * party host info — callers MUST use these instead of client-supplied
 * `playerId`/`name`/`isHost`.
 *
 * The party must be in `in-match` status with an `activeMatch` whose
 * `matchKey` matches and (when `gameId` is provided) whose `gameId` matches.
 */
export function authorizePartyJoin(
  gameId: string,
  matchKey: string,
  playerId: string | null,
  joinToken: string | null
): AuthorizePartyJoinResult {
  if (!playerId) {
    return { ok: false, error: 'Missing player info', reason: 'missing_player_id' };
  }

  const party = getPartyByActiveMatch(matchKey, gameId);
  if (!party) {
    return { ok: false, error: 'Match not found', reason: 'match_not_found' };
  }

  const member = party.members.get(playerId);
  if (!member) {
    return { ok: false, error: 'Not authorized for this match', reason: 'member_not_found' };
  }

  if (!joinToken || member.resumeToken !== joinToken) {
    return { ok: false, error: 'Not authorized for this match', reason: 'invalid_join_token' };
  }

  const hostMember = party.members.get(party.hostPlayerId);

  return {
    ok: true,
    member,
    party,
    hostPlayerId: party.hostPlayerId,
    hostConnected: hostMember?.connected ?? false,
    isHost: party.hostPlayerId === playerId,
    locale: normalizeMatchLocale(party.activeMatch?.locale),
  };
}

/**
 * Normalize a join-token value that may come from either the event payload or
 * the socket handshake auth. Returns `null` for missing/blank values so
 * `authorizePartyJoin` rejects them uniformly.
 */
export function normalizeJoinToken(payloadValue: unknown, socketValue: unknown): string | null {
  const value = typeof payloadValue === 'string' ? payloadValue : socketValue;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalize a client-supplied stable player id. Returns `null` for
 * missing/blank/non-string values.
 */
export function normalizeStablePlayerId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

// ─── Payload-shape helpers ────────────────────────────────────────────────────
//
// Socket.IO does not enforce an event's compile-time payload types at
// runtime — a connected client can send any JSON value for any field,
// regardless of what the `ClientToServerEvents` interface declares. Every
// socket handler (platform party layer and every game) must read a field
// through one of these helpers before calling a string/number-only method
// on it (`.trim()`, `.toUpperCase()`, arithmetic, array indexing). Calling
// such a method directly on an unchecked field throws a TypeError that is
// not caught anywhere in the Socket.IO dispatch path (see
// `apps/platform/server/logging/logger.ts`'s `uncaughtException` handler),
// which crashes the entire server process for every connected user — not
// just the connection that sent the bad payload.

/**
 * Read a client-supplied field as a string, or `undefined` if it isn't one.
 * Does not trim or otherwise validate content — callers still apply their
 * own `.trim()`/length/format checks on the returned value.
 */
export function readString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Read a client-supplied field as a finite number, or `undefined` if it
 * isn't one. Rejects `NaN`, `Infinity`, and non-number types (including
 * numeric strings) so arithmetic and range checks downstream can't be
 * bypassed by a wrong-typed payload.
 */
export function readFiniteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/**
 * Read a client-supplied field as a finite, non-negative integer index (for
 * array/board-position lookups such as a card or cell index), or
 * `undefined` if it isn't one.
 */
export function readArrayIndex(value: unknown): number | undefined {
  const n = readFiniteNumber(value);
  return n !== undefined && Number.isInteger(n) && n >= 0 ? n : undefined;
}

/**
 * Look up a player by a client-supplied id. Plain `players[id]` also resolves
 * inherited keys: `players['__proto__']` is `Object.prototype`, so a handler
 * that then writes `player.connected = true` would change every object in the
 * process. Only own entries count as players.
 */
export function getOwnPlayer<T>(players: Record<string, T>, playerId: unknown): T | undefined {
  return typeof playerId === 'string' && Object.prototype.hasOwnProperty.call(players, playerId)
    ? players[playerId]
    : undefined;
}

// ─── Absent-player recheck ───────────────────────────────────────────────────

/** How long a match waits for a dropped player before it moves on without them. */
export const ABSENT_PLAYER_GRACE_MS = 10_000;

interface AbsencePlayer {
  connected: boolean;
  /** When the player last dropped; without it a disconnected player counts as gone. */
  disconnectedAt?: number | null;
}

/** Start the grace period: a reload or a locked phone must not cost a turn or a vote. */
export function markPlayerDisconnected(player: AbsencePlayer): void {
  player.connected = false;
  player.disconnectedAt = Date.now();
}

/**
 * Mark a player as back. The first one back after everybody dropped restarts the
 * grace period of the others, who may just be a few seconds slower.
 */
export function markPlayerConnected(players: AbsencePlayer[], player: AbsencePlayer): void {
  if (!players.some((other) => other.connected)) {
    for (const other of players) other.disconnectedAt = Date.now();
  }
  player.connected = true;
}

/** Whether a match should move on without this player (gone for the whole grace period). */
export function isPlayerAbsent(player: AbsencePlayer | undefined): boolean {
  if (!player) return true;
  if (player.connected) return false;
  // Timers can fire a moment early compared to the wall clock.
  return Date.now() - (player.disconnectedAt ?? 0) >= ABSENT_PLAYER_GRACE_MS - 50;
}

export interface AbsentPlayerRecheck {
  /** Run `recheck` once the grace period has passed; a newer call restarts it. */
  schedule(roomCode: string, recheck: () => void): void;
}

/**
 * Delayed "is the match waiting for someone who is not here?" check, one timer
 * per room. When every player drops (e.g. all phones lock) and only some come
 * back, no further disconnect event tells the game to skip the missing player,
 * so handlers schedule this after a disconnect and after a reconnect. `recheck` runs in a timer: it
 * must verify that its room is still the live one.
 */
export function createAbsentPlayerRecheck(
  onError: (error: unknown) => void,
  delayMs: number = ABSENT_PLAYER_GRACE_MS
): AbsentPlayerRecheck {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  return {
    schedule(roomCode, recheck) {
      clearTimeout(timers.get(roomCode));
      const timer = setTimeout(() => {
        timers.delete(roomCode);
        try {
          recheck();
        } catch (error) {
          // An exception in a timer would take the whole process down.
          onError(error);
        }
      }, delayMs);
      timer.unref?.();
      timers.set(roomCode, timer);
    },
  };
}

// ─── Socket index helper ─────────────────────────────────────────────────────
//
// Every game maintains its own socket→{roomCode, playerId} index (used to
// resolve which room/player a raw socket event belongs to) and must remove a
// room's entries from it when that room is deleted — otherwise the index
// accumulates indefinitely in this process-lifetime map. Blackout, Imposter,
// Secret Signals, and Flip 7 each hand-rolled an identical implementation of
// this; `createSocketIndex` factors it into one canonical implementation so
// a future change to this logic (or a future ninth game) doesn't have to be
// copy-pasted and kept in sync by hand. Each game still gets its own private
// `Map` — call this once per game module, not once globally.

export interface SocketIndexEntry {
  roomCode: string;
  playerId: string;
}

export interface SocketIndex {
  set(socketId: string, roomCode: string, playerId: string): void;
  get(socketId: string): SocketIndexEntry | undefined;
  delete(socketId: string): void;
  /** Remove every entry pointing at `roomCode` (called when the room is deleted). */
  deleteForRoom(roomCode: string): void;
}

/** Create a new, private socket→{roomCode, playerId} index for one game module. */
export function createSocketIndex(): SocketIndex {
  const socketIndex = new Map<string, SocketIndexEntry>();
  return {
    set(socketId, roomCode, playerId) {
      socketIndex.set(socketId, { roomCode, playerId });
    },
    get(socketId) {
      return socketIndex.get(socketId);
    },
    delete(socketId) {
      socketIndex.delete(socketId);
    },
    deleteForRoom(roomCode) {
      for (const [socketId, index] of socketIndex.entries()) {
        if (index.roomCode === roomCode) {
          socketIndex.delete(socketId);
        }
      }
    },
  };
}

// ─── Host-sync helpers ───────────────────────────────────────────────────────

/**
 * Assign the game host role to `newHostId`, clearing it from every other
 * player. No-op if the target player does not exist.
 */
export function assignHost(room: GameRoomLike, newHostId: string): void {
  const nextHost = room.players[newHostId];
  if (!nextHost) return;
  for (const player of Object.values(room.players)) {
    player.isHost = player.id === newHostId;
  }
  room.hostId = newHostId;
}

/** Clear the host flag from every player and null out `hostId`. */
export function clearHost(room: GameRoomLike): void {
  for (const player of Object.values(room.players)) {
    player.isHost = false;
  }
  room.hostId = null;
}

/** Whether `playerId` refers to a currently-connected player in `room`. */
export function isConnectedPlayer(
  room: GameRoomLike,
  playerId: string | null | undefined
): boolean {
  return !!playerId && room.players[playerId]?.connected === true;
}

/**
 * If the current host is missing or disconnected, pick the first connected
 * player (respecting `playerOrder` when present) as the fallback host.
 * Returns `true` when a new host was assigned. Clears host state if nobody is
 * connected.
 */
export function restoreHostToFirstConnectedPlayer(room: GameRoomLike): boolean {
  if (isConnectedPlayer(room, room.hostId)) return false;

  const candidateIds = room.playerOrder ?? Object.keys(room.players);
  const nextHostId = candidateIds.find((playerId) => room.players[playerId]?.connected);
  if (!nextHostId) {
    clearHost(room);
    return false;
  }
  assignHost(room, nextHostId);
  return true;
}

/**
 * Sync the game room's host/owner to the platform party host. Sets `ownerId`
 * to the platform host; if that host is connected in the game room, makes them
 * the game host; otherwise falls back to the first connected player.
 */
export function syncRoomHostFromParty(room: GameRoomLike, hostPlayerId: string): void {
  room.ownerId = hostPlayerId;
  if (isConnectedPlayer(room, hostPlayerId)) {
    assignHost(room, hostPlayerId);
    return;
  }
  restoreHostToFirstConnectedPlayer(room);
}

/**
 * Sync host identity after a player joins. Always syncs from the platform
 * host; when `allowFallbackHost` is true (e.g. the platform host isn't
 * connected to the party yet) or the synced host isn't connected in the game
 * room, additionally restores a fallback host so the room is never host-less.
 */
export function syncRoomHostAfterJoin(
  room: GameRoomLike,
  hostPlayerId: string,
  allowFallbackHost: boolean
): void {
  syncRoomHostFromParty(room, hostPlayerId);
  if (allowFallbackHost || !isConnectedPlayer(room, room.hostId)) {
    restoreHostToFirstConnectedPlayer(room);
  }
}
