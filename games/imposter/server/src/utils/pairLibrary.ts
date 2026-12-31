import * as fs from 'fs';
import * as path from 'path';
import { WORD_MAX_LENGTH } from '../../../core/src/constants';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';

const pairLogger = createComponentLogger('imposter-pair-library');
type WordLocale = 'en' | 'de';
export type WordPair = readonly [string, string];

const FALLBACK_PAIRS: Record<WordLocale, WordPair[]> = {
  en: [
    ['Coffee', 'Tea'],
    ['Dog', 'Wolf'],
    ['Beach', 'Desert'],
  ],
  de: [
    ['Kaffee', 'Tee'],
    ['Hund', 'Wolf'],
    ['Strand', 'Wüste'],
  ],
};

const cache = new Map<WordLocale, WordPair[]>();

function readPairs(locale: WordLocale): WordPair[] {
  // Beside the source/compiled game module, so dev and dist use the same asset.
  const file = path.resolve(__dirname, `../../data/pairs.${locale}.csv`);
  const pairs: WordPair[] = [];
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    pairLogger.warn({ err }, 'word pairs unavailable — using built-in pairs');
    return FALLBACK_PAIRS[locale];
  }
  for (const [index, line] of raw.split(/\r?\n/).entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const words = line.split(',').map((word) => word.trim());
    const [first, second] = words;
    if (
      words.length !== 2 ||
      !first ||
      !second ||
      first === second ||
      words.some((word) => word.length > WORD_MAX_LENGTH)
    ) {
      pairLogger.warn({ locale, line: index + 1 }, 'invalid word pair skipped');
      continue;
    }
    pairs.push([first, second]);
  }
  return pairs.length > 0 ? pairs : FALLBACK_PAIRS[locale];
}

/** Two similar words per entry; either one can become the secret word. */
export function getWordPairs(locale: WordLocale): readonly WordPair[] {
  let pairs = cache.get(locale);
  if (!pairs) {
    pairs = readPairs(locale);
    cache.set(locale, pairs);
  }
  return pairs;
}
