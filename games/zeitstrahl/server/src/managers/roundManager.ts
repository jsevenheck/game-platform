import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import {
  ANSWER_SECONDS_OPTIONS,
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_PLAYERS,
  MIN_RESUME_MS,
  MIN_TOTAL_ROUNDS,
  POINTS_EXACT,
  START_EVENTS,
} from '../../../core/src/constants';
import { gapForYear, scoreRound } from '../../../core/src/rules';
import type { Phase, ServerPlayer, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { pickEvents } from '../utils/eventLibrary';

export class ZeitstrahlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZeitstrahlError';
  }
}

/** Only possible before the game starts. */
export function updateSettings(room: ServerRoom, totalRounds: number, answerSeconds: number): void {
  if (room.phase !== 'lobby')
    throw new ZeitstrahlError(`Cannot change settings in phase ${room.phase}`);
  if (
    !Number.isInteger(totalRounds) ||
    totalRounds < MIN_TOTAL_ROUNDS ||
    totalRounds > MAX_TOTAL_ROUNDS
  )
    throw new ZeitstrahlError(
      `Rounds must be a whole number between ${MIN_TOTAL_ROUNDS} and ${MAX_TOTAL_ROUNDS}`
    );
  if (!ANSWER_SECONDS_OPTIONS.some((option) => option === answerSeconds))
    throw new ZeitstrahlError('Unknown time limit');
  room.totalRounds = totalRounds;
  room.answerSeconds = answerSeconds;
}

export function startGame(room: ServerRoom, now: number = Date.now()): void {
  if (room.phase !== 'lobby') throw new ZeitstrahlError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new ZeitstrahlError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.players.length > MAX_PLAYERS)
    throw new ZeitstrahlError(`Too many players (max ${MAX_PLAYERS})`);
  const needed = START_EVENTS + room.totalRounds;
  const events = pickEvents(needed, room.locale, room.seenEventIds);
  if (events.length < needed) throw new ZeitstrahlError('Not enough unique events');
  room.timeline = events.slice(0, START_EVENTS).sort((a, b) => a.year - b.year);
  for (const event of room.timeline) room.seenEventIds.add(event.id);
  room.eventDeck = events.slice(START_EVENTS);
  beginRound(room, 1, now);
}

function beginRound(room: ServerRoom, round: number, now: number): void {
  const event = room.eventDeck[round - 1]!;
  room.currentRound = round;
  room.event = event;
  room.seenEventIds.add(event.id);
  room.picks = new Map();
  room.roundResult = null;
  room.deadline = room.answerSeconds > 0 ? now + room.answerSeconds * 1000 : null;
  room.phase = 'placing';
}

/**
 * Stores the chosen gap. Every tap arrives here, so the choice survives a reload
 * and counts when the time runs out; `confirmed` means the others need not wait.
 * `round` keeps a late tap out of the next round.
 */
export function placeEvent(
  room: ServerRoom,
  playerId: string,
  round: number,
  gap: number,
  confirmed: boolean
): void {
  if (room.phase !== 'placing')
    throw new ZeitstrahlError(`Cannot place event in phase ${room.phase}`);
  if (room.currentRound !== round) throw new ZeitstrahlError('The game has already moved on');
  if (!findPlayer(room, playerId)?.connected)
    throw new ZeitstrahlError('Player is not connected to this room');
  if (!Number.isInteger(gap) || gap < 0 || gap > room.timeline.length)
    throw new ZeitstrahlError('Unknown gap');
  room.picks.set(playerId, { gap, confirmed });
}

/** Whether the player has nothing left to do in the current phase. */
export function isPlayerDone(room: ServerRoom, playerId: string): boolean {
  return room.phase === 'placing' && room.picks.get(playerId)?.confirmed === true;
}

function finishPlacing(room: ServerRoom): void {
  const result = scoreRound(room.timeline, room.event!.year, room.picks);
  for (const [playerId, points] of Object.entries(result.pointsGained)) {
    room.scores.set(playerId, (room.scores.get(playerId) ?? 0) + points);
    if (points === POINTS_EXACT) room.hits.set(playerId, (room.hits.get(playerId) ?? 0) + 1);
  }
  room.roundResult = result;
  room.deadline = null;
  room.phase = 'reveal';
}

/** Milliseconds until the match goes on without the player; Infinity while connected. */
function graceLeft(player: ServerPlayer, now: number): number {
  if (player.connected) return Infinity;
  return Math.max(0, (player.disconnectedAt ?? 0) + ABSENT_PLAYER_GRACE_MS - now);
}

/** Everyone was gone and someone is back: nobody should return to an expired clock. */
export function resumeClock(room: ServerRoom, now: number = Date.now()): void {
  if (room.deadline !== null) room.deadline = Math.max(room.deadline, now + MIN_RESUME_MS);
}

/**
 * Reveals the round once nobody is missing or the time is up. Returns when to
 * check again, or null when only a player can move the game on.
 */
export function settleRoom(room: ServerRoom, now: number = Date.now()): number | null {
  if (room.phase !== 'placing') return null;
  // Without anyone watching, the match pauses; `resumeClock` continues it.
  if (!room.players.some((player) => player.connected)) return null;
  const waits = room.players
    .filter((player) => !isPlayerDone(room, player.id))
    .map((player) => graceLeft(player, now))
    .filter((wait) => wait > 0);
  const timeLeft = room.deadline === null ? Infinity : room.deadline - now;
  if (waits.length === 0 || timeLeft <= 0) {
    finishPlacing(room);
    return null;
  }
  const next = Math.min(timeLeft, ...waits);
  return Number.isFinite(next) ? next : null;
}

/** Host moves on without the players who have not confirmed yet. */
export function skipWaiting(room: ServerRoom, phase: Phase, round: number): void {
  if (room.phase !== phase || room.currentRound !== round)
    throw new ZeitstrahlError('The game has already moved on');
  if (room.phase !== 'placing')
    throw new ZeitstrahlError(`Cannot skip waiting in phase ${room.phase}`);
  if (!room.players.some((player) => isPlayerDone(room, player.id)))
    throw new ZeitstrahlError('At least one player must have finished first');
  finishPlacing(room);
}

export function nextRound(room: ServerRoom, now: number = Date.now()): void {
  if (room.phase !== 'reveal') throw new ZeitstrahlError(`Cannot advance in phase ${room.phase}`);
  const event = room.event!;
  room.timeline.splice(gapForYear(room.timeline, event.year), 0, event);
  room.roundResult = null;
  room.event = null;
  if (room.currentRound >= room.totalRounds) room.phase = 'ended';
  else beginRound(room, room.currentRound + 1, now);
}
