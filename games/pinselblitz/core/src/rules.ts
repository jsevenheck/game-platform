import {
  HINT_TIMES,
  LETTERS_PER_HINT,
  MAX_GUESS_LENGTH,
  MAX_GUESS_POINTS,
  MIN_GUESS_POINTS,
} from './constants';
import type { GuessResult, Word } from './types';

const ARTICLES = /^(?:der|die|das|den|ein|eine|einen|the|an|a)\s+/u;
const LETTER = /[\p{L}\p{N}]/u;

/** Cleans a typed guess for display; null when nothing usable is left. */
export function readGuess(value: string): string | null {
  const text = value
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
  return text.length > 0 && text.length <= MAX_GUESS_LENGTH ? text : null;
}

/** Case, spaces, hyphens, articles and the spelling of umlauts do not matter. */
export function toComparable(value: string): string {
  return value
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(ARTICLES, '')
    .replace(/ä/gu, 'ae')
    .replace(/ö/gu, 'oe')
    .replace(/ü/gu, 'ue')
    .replace(/ß/gu, 'ss')
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Whether one letter is wrong, missing, extra, or two neighbours are swapped. */
export function isOneTypoAway(a: string, b: string): boolean {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  const restA = a.slice(start);
  const restB = b.slice(start);
  if (a.length !== b.length)
    return a.length > b.length ? restA.slice(1) === restB : restB.slice(1) === restA;
  if (restA.slice(1) === restB.slice(1)) return true;
  return restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2);
}

/** Words this long do not turn up in unrelated words by chance, unlike "Ei" or "ant". */
const MIN_CONTAINED_LENGTH = 5;

/** Whether the guess mentions the answer: as separate words, or inside a longer word. */
function mentions(guess: string, answer: string): boolean {
  if (answer.length >= MIN_CONTAINED_LENGTH && toComparable(guess).includes(answer)) return true;
  const words = guess.split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
  return words.some((_, start) =>
    words.some((_, end) => toComparable(words.slice(start, end + 1).join(' ')) === answer)
  );
}

/** `close` covers everything that would give the word away if others could read it. */
export function judgeGuess(word: Word, guess: string): GuessResult {
  const typed = toComparable(guess);
  const answers = [word.text, ...word.aliases].map(toComparable);
  if (answers.includes(typed)) return 'correct';
  const isClose = answers.some(
    (answer) => mentions(guess, answer) || (answer.length >= 4 && isOneTypoAway(typed, answer))
  );
  return isClose ? 'close' : 'wrong';
}

/** Full points at once, falling evenly to the minimum at the end of the time. */
export function pointsForGuess(remainingMs: number, totalMs: number): number {
  const share = Math.max(0, Math.min(1, remainingMs / totalMs));
  return Math.round(MIN_GUESS_POINTS + (MAX_GUESS_POINTS - MIN_GUESS_POINTS) * share);
}

/** The average over all guessers, so drawing pays the same in small and large groups. */
export function pointsForDrawer(guesserPoints: readonly number[]): number {
  if (guesserPoints.length === 0) return 0;
  return Math.round(guesserPoints.reduce((sum, points) => sum + points, 0) / guesserPoints.length);
}

/** Positions of the letters that hints may reveal, in random order. */
export function pickHintPositions(word: string, random: () => number = Math.random): number[] {
  const letters = [...word].flatMap((char, index) => (LETTER.test(char) ? [index] : []));
  const count = Math.min(HINT_TIMES.length, Math.floor(letters.length / LETTERS_PER_HINT));
  const picked: number[] = [];
  while (picked.length < count)
    picked.push(letters.splice(Math.floor(random() * letters.length), 1)[0]!);
  return picked;
}

/** Hides every letter except the revealed ones; spaces and hyphens stay visible. */
export function maskWord(word: string, revealed: readonly number[]): (string | null)[] {
  return [...word].map((char, index) =>
    LETTER.test(char) && !revealed.includes(index) ? null : char
  );
}
