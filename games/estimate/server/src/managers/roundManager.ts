import {
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_GUESSES_TO_SKIP,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
  GUESS_VALUE_LIMIT,
} from '../../../core/src/constants';
import type { Phase, Scoring, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { getQuestionLibrary, pickRandomQuestions } from '../utils/questionLibrary';
import { computeRoundPoints } from './scoreManager';

export class EstimateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EstimateError';
  }
}

export function isFiniteGuess(guess: unknown): guess is number {
  return (
    typeof guess === 'number' && Number.isFinite(guess) && Math.abs(guess) <= GUESS_VALUE_LIMIT
  );
}

export function allConnectedPlayersSubmitted(room: ServerRoom): boolean {
  return room.players.filter((p) => p.connected).every((p) => room.guesses.has(p.id));
}

function prepareQuestionDeck(room: ServerRoom): void {
  const deck = pickRandomQuestions(room.totalRounds, room.locale, room.seenQuestionIds);
  if (deck.length < room.totalRounds) {
    throw new EstimateError(
      `Need ${room.totalRounds} unique questions, library has ${deck.length}`
    );
  }
  room.questionDeck = deck;
}

/** Host picks how many rounds to play; only possible before the game starts. */
export function setTotalRounds(room: ServerRoom, totalRounds: number): void {
  if (room.phase !== 'lobby') {
    throw new EstimateError(`Cannot change rounds in phase ${room.phase}`);
  }
  const maxRounds = Math.min(MAX_TOTAL_ROUNDS, getQuestionLibrary(room.locale).length);
  if (!Number.isInteger(totalRounds) || totalRounds < MIN_TOTAL_ROUNDS || totalRounds > maxRounds) {
    throw new EstimateError(
      `Rounds must be a whole number between ${MIN_TOTAL_ROUNDS} and ${maxRounds}`
    );
  }
  room.totalRounds = totalRounds;
}

/** Host picks how rounds are scored; only possible before the game starts. */
export function setScoring(room: ServerRoom, scoring: unknown): void {
  if (room.phase !== 'lobby') {
    throw new EstimateError(`Cannot change settings in phase ${room.phase}`);
  }
  if (scoring !== 'closest' && scoring !== 'podium') throw new EstimateError('Invalid scoring');
  room.scoring = scoring satisfies Scoring;
}

/** Start the first round. The host triggers this. */
export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby') {
    throw new EstimateError(`Cannot start game in phase ${room.phase}`);
  }
  const connectedPlayers = room.players.filter((player) => player.connected);
  if (connectedPlayers.length < MIN_PLAYERS) {
    throw new EstimateError(
      `Need at least ${MIN_PLAYERS} connected players to start, have ${connectedPlayers.length}`
    );
  }
  if (room.players.length > MAX_PLAYERS) {
    throw new EstimateError(`Too many players (max ${MAX_PLAYERS})`);
  }

  // Reset scores.
  for (const p of room.players) room.scores.set(p.id, 0);

  room.currentRound = 0;
  prepareQuestionDeck(room);
  advanceRound(room);
}

function advanceRound(room: ServerRoom): void {
  room.currentRound += 1;
  room.question = room.questionDeck[room.currentRound - 1] ?? null;
  if (!room.question) {
    throw new EstimateError(`Question deck exhausted at round ${room.currentRound}`);
  }
  room.seenQuestionIds.add(room.question.id);
  room.guesses.clear();
  room.waitingSkipped = false;
  room.phase = 'guessing';
}

/** Submit (or overwrite) a player's guess for the current round. */
export function submitGuess(room: ServerRoom, playerId: string, guess: number): void {
  if (room.phase !== 'guessing') {
    throw new EstimateError(`Cannot submit guess in phase ${room.phase}`);
  }
  const player = findPlayer(room, playerId);
  if (!player) {
    throw new EstimateError(`Player ${playerId} not in room`);
  }
  if (!player.connected) {
    throw new EstimateError(`Player ${playerId} is disconnected`);
  }
  if (!isFiniteGuess(guess)) {
    throw new EstimateError('Invalid guess');
  }

  room.guesses.set(playerId, guess);

  if (allConnectedPlayersSubmitted(room)) {
    // Server-driven auto-transition: the room view will show all guesses,
    // but the solution stays hidden until the host explicitly reveals.
    room.phase = 'allSubmitted';
  }
}

/** Host goes on without the players who have not guessed yet. */
export function skipWaiting(room: ServerRoom, round: number): void {
  if (room.phase !== 'guessing' || room.currentRound !== round) {
    throw new EstimateError('The game has already moved on');
  }
  if (room.guesses.size < MIN_GUESSES_TO_SKIP) {
    throw new EstimateError(`At least ${MIN_GUESSES_TO_SKIP} player must have guessed first`);
  }
  room.waitingSkipped = true;
  room.phase = 'allSubmitted';
}

/** Host reveals the solution; winners are computed and awarded. */
export function revealSolution(room: ServerRoom): void {
  if (room.phase !== 'allSubmitted') {
    throw new EstimateError(`Cannot reveal in phase ${room.phase}`);
  }
  if (!room.question) {
    throw new EstimateError('No question to reveal');
  }

  const guesses = Array.from(room.guesses.entries()).map(([playerId, guess]) => ({
    playerId,
    guess,
  }));
  const points = computeRoundPoints(guesses, room.question.answer, room.scoring);
  for (const [id, earned] of Object.entries(points)) {
    room.scores.set(id, (room.scores.get(id) ?? 0) + earned);
  }

  // Phase stays 'reveal' so clients continue to show the solution +
  // winner banner; host then presses "Nächste Frage" to advance.
  room.phase = 'reveal';
}

/** Host advances to the next round, or finishes the game. */
export function nextRound(room: ServerRoom): void {
  if (room.phase !== 'reveal') {
    throw new EstimateError(`Cannot advance in phase ${room.phase}`);
  }

  if (room.currentRound >= room.totalRounds) {
    finishGame(room);
    return;
  }
  advanceRound(room);
}

/** Host restarts the game in the same room (scores reset, new questions). */
export function restartGame(room: ServerRoom): void {
  const currentPhase = room.phase;
  if (currentPhase !== 'ended' && currentPhase !== 'reveal') {
    throw new EstimateError(`Cannot restart in phase ${currentPhase}`);
  }
  for (const p of room.players) room.scores.set(p.id, 0);
  room.currentRound = 0;
  room.question = null;
  room.questionDeck = [];
  room.guesses.clear();
  room.phase = 'lobby' as Phase;
}

function finishGame(room: ServerRoom): void {
  room.phase = 'ended';
  // Keep the last question + guesses so the final view can show who
  // won the deciding round.
}

/** Convenience: returns the list of playerIds that submitted this round. */
export function submittedPlayerIds(room: ServerRoom): string[] {
  return Array.from(room.guesses.keys());
}
