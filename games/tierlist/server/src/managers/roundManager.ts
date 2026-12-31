import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import { pickUnseen } from '../../../../../apps/platform/server/party/partyMemory';
import {
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_LISTS_TO_SKIP,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
} from '../../../core/src/constants';
import { scoreRound } from '../../../core/src/rules';
import type { Phase, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { getTopicLibrary } from '../utils/topicLibrary';

export class TierlistError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TierlistError';
  }
}

/** The host picks the match length; only possible before the game starts. */
export function updateSettings(room: ServerRoom, totalRounds: number): void {
  if (room.phase !== 'lobby')
    throw new TierlistError(`Cannot change settings in phase ${room.phase}`);
  if (
    !Number.isInteger(totalRounds) ||
    totalRounds < MIN_TOTAL_ROUNDS ||
    totalRounds > MAX_TOTAL_ROUNDS
  )
    throw new TierlistError(
      `Rounds must be a whole number between ${MIN_TOTAL_ROUNDS} and ${MAX_TOTAL_ROUNDS}`
    );
  room.totalRounds = totalRounds;
}

export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby') throw new TierlistError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new TierlistError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.players.length > MAX_PLAYERS)
    throw new TierlistError(`Too many players (max ${MAX_PLAYERS})`);
  const library = getTopicLibrary(room.locale);
  if (library.length < room.totalRounds) throw new TierlistError('Not enough unique topics');
  room.topicDeck = pickUnseen(library, room.totalRounds, room.seenTopicIds, (topic) => topic.id);
  beginRound(room, 1);
}

function beginRound(room: ServerRoom, round: number): void {
  const topic = room.topicDeck[round - 1]!;
  room.currentRound = round;
  room.topic = topic;
  room.seenTopicIds.add(topic.id);
  room.lists = new Map();
  room.roundResult = null;
  room.phase = 'ranking';
}

/**
 * Hands in a complete list; a new one replaces the old one until the reveal.
 * `round` keeps a late list out of the next topic.
 */
export function submitList(
  room: ServerRoom,
  playerId: string,
  round: number,
  list: number[]
): void {
  if (room.phase !== 'ranking')
    throw new TierlistError(`Cannot submit list in phase ${room.phase}`);
  if (room.currentRound !== round) throw new TierlistError('The game has already moved on');
  if (!findPlayer(room, playerId)?.connected)
    throw new TierlistError('Player is not connected to this room');
  room.lists.set(playerId, list);
}

/** Whether the player has nothing left to do in the current phase. */
export function isPlayerDone(room: ServerRoom, playerId: string): boolean {
  return room.phase === 'ranking' && room.lists.has(playerId);
}

/**
 * - `open`: a connected player still has to act, or nobody is connected.
 * - `grace`: only players who dropped a moment ago are missing.
 * - `complete`: the phase can end.
 */
export type StepState = 'open' | 'grace' | 'complete';

export function getStepState(room: ServerRoom, now: number = Date.now()): StepState {
  if (room.phase !== 'ranking') return 'open';
  if (!room.players.some((player) => player.connected)) return 'open';
  const missing = room.players.filter((player) => !isPlayerDone(room, player.id));
  if (missing.some((player) => player.connected)) return 'open';
  const recentlyDropped = missing.some(
    (player) => now - (player.disconnectedAt ?? 0) < ABSENT_PLAYER_GRACE_MS
  );
  return recentlyDropped ? 'grace' : 'complete';
}

function finishRanking(room: ServerRoom): void {
  const result = scoreRound(room.lists);
  for (const [playerId, points] of Object.entries(result.pointsGained))
    room.scores.set(playerId, (room.scores.get(playerId) ?? 0) + points);
  room.history.push(room.lists);
  room.roundResult = result;
  room.phase = 'reveal';
}

/** Reveals the round once nobody is missing any more. */
export function settleRoom(room: ServerRoom, now: number = Date.now()): StepState {
  const state = getStepState(room, now);
  if (state === 'complete') finishRanking(room);
  return state;
}

/** Host moves on without the players who have not handed in a list yet. */
export function skipWaiting(room: ServerRoom, phase: Phase, round: number): void {
  if (room.phase !== phase || room.currentRound !== round)
    throw new TierlistError('The game has already moved on');
  if (room.phase !== 'ranking')
    throw new TierlistError(`Cannot skip waiting in phase ${room.phase}`);
  if (room.lists.size < MIN_LISTS_TO_SKIP)
    throw new TierlistError(`At least ${MIN_LISTS_TO_SKIP} players must have finished first`);
  finishRanking(room);
}

export function nextRound(room: ServerRoom): void {
  if (room.phase !== 'reveal') throw new TierlistError(`Cannot advance in phase ${room.phase}`);
  if (room.currentRound >= room.totalRounds) room.phase = 'ended';
  else beginRound(room, room.currentRound + 1);
}
