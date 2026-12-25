import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import {
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
  MIN_VOTES_TO_SKIP,
} from '../../../core/src/constants';
import { scoreRound } from '../../../core/src/rules';
import type { Phase, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { getPromptLibrary, pickPrompts } from '../utils/promptLibrary';

export class FingerzeigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FingerzeigError';
  }
}

/** The host picks the match length; only possible before the game starts. */
export function updateSettings(room: ServerRoom, totalRounds: number): void {
  if (room.phase !== 'lobby')
    throw new FingerzeigError(`Cannot change settings in phase ${room.phase}`);
  const maxRounds = Math.min(MAX_TOTAL_ROUNDS, getPromptLibrary(room.locale).length);
  if (!Number.isInteger(totalRounds) || totalRounds < MIN_TOTAL_ROUNDS || totalRounds > maxRounds)
    throw new FingerzeigError(
      `Rounds must be a whole number between ${MIN_TOTAL_ROUNDS} and ${maxRounds}`
    );
  room.totalRounds = totalRounds;
}

export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby') throw new FingerzeigError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new FingerzeigError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.players.length > MAX_PLAYERS)
    throw new FingerzeigError(`Too many players (max ${MAX_PLAYERS})`);
  const deck = pickPrompts(room.totalRounds, room.locale, room.seenPromptIds);
  if (deck.length < room.totalRounds) throw new FingerzeigError('Not enough unique prompts');
  room.promptDeck = deck;
  beginRound(room, 1);
}

function beginRound(room: ServerRoom, round: number): void {
  const prompt = room.promptDeck[round - 1];
  if (!prompt) throw new FingerzeigError('Not enough unique prompts');
  room.currentRound = round;
  room.prompt = prompt;
  room.seenPromptIds.add(prompt.id);
  room.votes.clear();
  room.roundResult = null;
  room.phase = 'voting';
}

/**
 * Points at a player: also oneself, also someone who is offline. A new vote
 * replaces the old one. `round` keeps a late tap out of the next prompt.
 */
export function submitVote(
  room: ServerRoom,
  playerId: string,
  round: number,
  targetId: string
): void {
  if (room.phase !== 'voting')
    throw new FingerzeigError(`Cannot submit vote in phase ${room.phase}`);
  if (room.currentRound !== round) throw new FingerzeigError('The game has already moved on');
  if (!findPlayer(room, playerId)?.connected)
    throw new FingerzeigError('Player is not connected to this room');
  const target = findPlayer(room, targetId);
  if (!target) throw new FingerzeigError('Unknown player');
  room.votes.set(playerId, target.id);
}

/** Whether the player has nothing left to do in the current phase. */
export function isPlayerDone(room: ServerRoom, playerId: string): boolean {
  return room.phase === 'voting' && room.votes.has(playerId);
}

/**
 * - `open`: a connected player still has to act, or nobody is connected.
 * - `grace`: only players who dropped a moment ago are missing.
 * - `complete`: the phase can end.
 */
export type StepState = 'open' | 'grace' | 'complete';

export function getStepState(room: ServerRoom, now: number = Date.now()): StepState {
  if (room.phase !== 'voting') return 'open';
  if (!room.players.some((player) => player.connected)) return 'open';
  const missing = room.players.filter((player) => !isPlayerDone(room, player.id));
  if (missing.some((player) => player.connected)) return 'open';
  const recentlyDropped = missing.some(
    (player) => now - (player.disconnectedAt ?? 0) < ABSENT_PLAYER_GRACE_MS
  );
  return recentlyDropped ? 'grace' : 'complete';
}

function finishVoting(room: ServerRoom): void {
  const result = scoreRound(room.votes);
  for (const [playerId, points] of Object.entries(result.pointsGained))
    room.scores.set(playerId, (room.scores.get(playerId) ?? 0) + points);
  for (const { playerId, voterIds } of result.tally)
    room.votesReceived.set(playerId, (room.votesReceived.get(playerId) ?? 0) + voterIds.length);
  room.roundResult = result;
  room.phase = 'reveal';
}

/** Reveals the round once nobody is missing any more. */
export function settleRoom(room: ServerRoom, now: number = Date.now()): StepState {
  const state = getStepState(room, now);
  if (state === 'complete') finishVoting(room);
  return state;
}

/** Host moves on without the players who have not voted yet. */
export function skipWaiting(room: ServerRoom, phase: Phase, round: number): void {
  if (room.phase !== phase || room.currentRound !== round)
    throw new FingerzeigError('The game has already moved on');
  if (room.phase !== 'voting')
    throw new FingerzeigError(`Cannot skip waiting in phase ${room.phase}`);
  if (room.votes.size < MIN_VOTES_TO_SKIP)
    throw new FingerzeigError(`At least ${MIN_VOTES_TO_SKIP} players must have voted first`);
  finishVoting(room);
}

export function nextRound(room: ServerRoom): void {
  if (room.phase !== 'reveal') throw new FingerzeigError(`Cannot advance in phase ${room.phase}`);
  if (room.currentRound >= room.totalRounds) room.phase = 'ended';
  else beginRound(room, room.currentRound + 1);
}
