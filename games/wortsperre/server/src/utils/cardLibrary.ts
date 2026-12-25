import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import { FORBIDDEN_WORDS } from '../../../core/src/constants';
import type { Card } from '../../../core/src/types';

const logger = createComponentLogger('wortsperre-card-library');
const MAX_WORD_LENGTH = 30;
type Locale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<Locale, Card[]>();

/**
 * One card per line: the word, then its forbidden words, separated by commas.
 * Empty lines and lines starting with `#` are ignored. The languages have their
 * own cards, because forbidden words cannot be translated one to one.
 */
function loadCards(locale: Locale): Card[] {
  const file = path.resolve(__dirname, `../../data/cards.${locale}.csv`);
  const cards: Card[] = [];
  const seenWords = new Set<string>();
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const words = line.split(',').map((word) => word.trim());
    const unique = new Set(words.map((word) => word.toLowerCase()));
    if (
      words.length !== FORBIDDEN_WORDS + 1 ||
      unique.size !== words.length ||
      seenWords.has(words[0]!.toLowerCase()) ||
      words.some((word) => !word || word.length > MAX_WORD_LENGTH)
    ) {
      logger.warn({ locale, line: index + 1 }, 'invalid card skipped');
      continue;
    }
    seenWords.add(words[0]!.toLowerCase());
    cards.push({ id: `${locale}-${index + 1}`, word: words[0]!, forbidden: words.slice(1) });
  }
  return cards;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getCardLibrary(locale: Locale = 'en'): readonly Card[] {
  let cards = cache.get(locale);
  if (!cards) {
    cards = loadCards(locale);
    if (cards.length === 0) throw new Error(`No valid cards for locale ${locale}`);
    cache.set(locale, cards);
  }
  return cards;
}

/**
 * A random card the party has not played yet. Once all were played it starts
 * over, but without the cards in `keepOutIds`, which are still on the table.
 */
export function drawCard(
  locale: Locale,
  seenCardIds: Set<string>,
  keepOutIds: readonly string[] = []
): Card {
  const library = getCardLibrary(locale);
  let candidates = library.filter((card) => !seenCardIds.has(card.id));
  if (candidates.length === 0) {
    seenCardIds.clear();
    candidates = library.filter((card) => !keepOutIds.includes(card.id));
    if (candidates.length === 0) candidates = [...library];
  }
  const card = candidates[Math.floor(Math.random() * candidates.length)]!;
  seenCardIds.add(card.id);
  return card;
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setCardFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
