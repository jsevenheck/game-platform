import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import {
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_BLUFFS_TO_SKIP,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
  MIN_VOTES_TO_SKIP,
} from '../../../core/src/constants';
import {
  buildOptions,
  compareNumberOptions,
  formatNumber,
  isRealAnswer,
  normalizeBluff,
  parseWholeNumber,
  scoreRound,
} from '../../../core/src/rules';
import type { GameMode, Phase, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { getQuestionLibrary, pickQuestions, shuffle } from '../utils/questionLibrary';

export class BluffQuizError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BluffQuizError';
  }
}

export function isGameMode(value: unknown): value is GameMode {
  return value === 'words' || value === 'numbers';
}

/** The host picks match length and mode; only possible before the game starts. */
export function updateSettings(
  room: ServerRoom,
  totalRounds: number,
  mode: GameMode = room.mode
): void {
  if (room.phase !== 'lobby')
    throw new BluffQuizError(`Cannot change settings in phase ${room.phase}`);
  const maxRounds = Math.min(MAX_TOTAL_ROUNDS, getQuestionLibrary(room.locale, mode).length);
  if (!Number.isInteger(totalRounds) || totalRounds < MIN_TOTAL_ROUNDS || totalRounds > maxRounds)
    throw new BluffQuizError(
      `Rounds must be a whole number between ${MIN_TOTAL_ROUNDS} and ${maxRounds}`
    );
  room.totalRounds = totalRounds;
  room.mode = mode;
}

export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby') throw new BluffQuizError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new BluffQuizError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.players.length > MAX_PLAYERS)
    throw new BluffQuizError(`Too many players (max ${MAX_PLAYERS})`);
  const deck = pickQuestions(room.totalRounds, room.locale, room.seenQuestionIds, room.mode);
  if (deck.length < room.totalRounds) throw new BluffQuizError('Not enough unique questions');
  room.questionDeck = deck;
  beginRound(room, 1);
}

function beginRound(room: ServerRoom, round: number): void {
  const question = room.questionDeck[round - 1];
  if (!question) throw new BluffQuizError('Not enough unique questions');
  room.currentRound = round;
  room.question = question;
  room.seenQuestionIds.add(question.id);
  room.bluffs.clear();
  room.knewAnswerIds.clear();
  room.options = [];
  room.votes.clear();
  room.roundResult = null;
  room.phase = 'writing';
}

function requireConnectedPlayer(room: ServerRoom, playerId: string): void {
  if (!findPlayer(room, playerId)?.connected)
    throw new BluffQuizError('Player is not connected to this room');
}

function readBluff(room: ServerRoom, rawBluff: unknown): string {
  if (room.mode === 'numbers') {
    const value = parseWholeNumber(rawBluff);
    if (value === null) throw new BluffQuizError('Please enter a whole number');
    return formatNumber(value, room.locale);
  }
  const bluff = normalizeBluff(rawBluff, room.locale);
  if (!bluff) throw new BluffQuizError('Please enter a valid bluff');
  return bluff;
}

export function submitBluff(room: ServerRoom, playerId: string, rawBluff: unknown): void {
  if (room.phase !== 'writing' || !room.question)
    throw new BluffQuizError(`Cannot submit a bluff in phase ${room.phase}`);
  requireConnectedPlayer(room, playerId);
  if (isPlayerDone(room, playerId)) throw new BluffQuizError('Bluff already submitted');
  const bluff = readBluff(room, rawBluff);
  // The submission counts either way. Rejecting the real answer would let a
  // player test guesses until one is refused.
  if (isRealAnswer(room.question, bluff)) room.knewAnswerIds.add(playerId);
  else room.bluffs.set(playerId, bluff);
}

export function submitVote(room: ServerRoom, playerId: string, optionId: string): void {
  if (room.phase !== 'voting') throw new BluffQuizError(`Cannot vote in phase ${room.phase}`);
  requireConnectedPlayer(room, playerId);
  if (room.knewAnswerIds.has(playerId))
    throw new BluffQuizError('You already know the real answer');
  if (room.votes.has(playerId)) throw new BluffQuizError('Vote already submitted');
  const option = room.options.find((candidate) => candidate.id === optionId);
  if (!option) throw new BluffQuizError('Unknown answer option');
  if (option.authorIds.includes(playerId))
    throw new BluffQuizError('You cannot vote for your own bluff');
  room.votes.set(playerId, option.id);
}

/** Whether the player has nothing left to do in the current phase. */
export function isPlayerDone(room: ServerRoom, playerId: string): boolean {
  if (room.phase === 'writing')
    return room.bluffs.has(playerId) || room.knewAnswerIds.has(playerId);
  if (room.phase === 'voting') return room.votes.has(playerId) || room.knewAnswerIds.has(playerId);
  return false;
}

/**
 * - `open`: a connected player still has to act, or nobody is connected.
 * - `grace`: only players who dropped a moment ago are missing.
 * - `complete`: the phase can end.
 */
export type StepState = 'open' | 'grace' | 'complete';

export function getStepState(room: ServerRoom, now: number = Date.now()): StepState {
  if (room.phase !== 'writing' && room.phase !== 'voting') return 'open';
  if (!room.players.some((player) => player.connected)) return 'open';
  const missing = room.players.filter((player) => !isPlayerDone(room, player.id));
  if (missing.some((player) => player.connected)) return 'open';
  const recentlyDropped = missing.some(
    (player) => now - (player.disconnectedAt ?? 0) < ABSENT_PLAYER_GRACE_MS
  );
  return recentlyDropped ? 'grace' : 'complete';
}

function finishWriting(room: ServerRoom): void {
  const options = buildOptions(room.question!, room.bluffs);
  // Numbers are easier to compare by size, and the order says nothing about the author.
  const ordered = room.mode === 'numbers' ? options.sort(compareNumberOptions) : shuffle(options);
  room.options = ordered.map((option, index) => ({
    ...option,
    // Unique per round, so a late vote can never hit an option of the next round.
    id: `${room.currentRound}-${index}`,
  }));
  room.phase = 'voting';
}

function finishVoting(room: ServerRoom): void {
  const result = scoreRound(room.options, room.votes, room.knewAnswerIds);
  for (const [playerId, points] of Object.entries(result.pointsGained))
    room.scores.set(playerId, (room.scores.get(playerId) ?? 0) + points);
  room.roundResult = result;
  room.phase = 'reveal';
}

function finishStep(room: ServerRoom): void {
  if (room.phase === 'writing') finishWriting(room);
  else if (room.phase === 'voting') finishVoting(room);
}

/** Ends every phase that is complete (voting can be complete at once if all knew the answer). */
export function settleRoom(room: ServerRoom, now: number = Date.now()): StepState {
  let state = getStepState(room, now);
  while (state === 'complete') {
    finishStep(room);
    state = getStepState(room, now);
  }
  return state;
}

/** Host moves on without the players who have not answered yet. */
export function skipWaiting(room: ServerRoom, phase: Phase, round: number): void {
  if (room.phase !== phase || room.currentRound !== round)
    throw new BluffQuizError('The game has already moved on');
  if (room.phase !== 'writing' && room.phase !== 'voting')
    throw new BluffQuizError(`Cannot skip waiting in phase ${room.phase}`);
  const done = room.players.filter((player) => isPlayerDone(room, player.id)).length;
  const needed = room.phase === 'writing' ? MIN_BLUFFS_TO_SKIP : MIN_VOTES_TO_SKIP;
  if (done < needed)
    throw new BluffQuizError(`At least ${needed} players must have answered first`);
  finishStep(room);
}

export function nextRound(room: ServerRoom): void {
  if (room.phase !== 'reveal') throw new BluffQuizError(`Cannot advance in phase ${room.phase}`);
  if (room.currentRound >= room.totalRounds) room.phase = 'ended';
  else beginRound(room, room.currentRound + 1);
}
