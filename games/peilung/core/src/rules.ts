import { MAX_CLUE_LENGTH, SCALE_MAX, SCALE_MIN, SCORE_BANDS, TARGET_MARGIN } from './constants';
import type { TurnResult } from './types';

/** Control characters, zero-width characters and bidi overrides. */
const INVISIBLE = /[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu;

/** Tidies a clue; null when it is empty or too long. */
export function normalizeClue(value: unknown): string | null {
  // The raw length is checked first, so nobody can make the server tidy megabytes.
  if (typeof value !== 'string' || value.length > MAX_CLUE_LENGTH * 4) return null;
  const clue = value.normalize('NFKC').replace(INVISIBLE, ' ').replace(/\s+/gu, ' ').trim();
  return clue.length > 0 && clue.length <= MAX_CLUE_LENGTH ? clue : null;
}

/** "About 70" would give the spot away. */
export function containsNumber(clue: string): boolean {
  return /\p{N}/u.test(clue);
}

export function isValidGuess(value: number): boolean {
  return Number.isInteger(value) && value >= SCALE_MIN && value <= SCALE_MAX;
}

/** `random` is in [0, 1). */
export function pickTarget(random: number): number {
  const lowest = SCALE_MIN + TARGET_MARGIN;
  return lowest + Math.floor(random * (SCALE_MAX - TARGET_MARGIN - lowest + 1));
}

export function pointsForGuess(guess: number, target: number): number {
  const distance = Math.abs(guess - target);
  return SCORE_BANDS.find((band) => distance <= band.maxDistance)?.points ?? 0;
}

export function scoreTurn(
  target: number,
  guesses: ReadonlyMap<string, number>,
  clueGiverId: string
): TurnResult {
  const results = [...guesses]
    .map(([playerId, value]) => ({ playerId, value, points: pointsForGuess(value, target) }))
    .sort((a, b) => Math.abs(a.value - target) - Math.abs(b.value - target));
  const sum = results.reduce((total, guess) => total + guess.points, 0);
  const averagePoints = results.length > 0 ? Math.round(sum / results.length) : 0;
  return {
    target,
    guesses: results,
    averagePoints,
    pointsGained: {
      ...Object.fromEntries(results.map((guess) => [guess.playerId, guess.points])),
      [clueGiverId]: averagePoints,
    },
  };
}
