import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import { MAX_WORD_LENGTH, WORD_CHOICES } from '../../../core/src/constants';
import { toComparable } from '../../../core/src/rules';
import type { Locale, Word } from '../../../core/src/types';

const logger = createComponentLogger('pinselblitz-word-library');
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<Locale, Word[]>();

/**
 * One word per line, followed by other accepted answers, separated by `|`.
 * Empty lines and lines starting with `#` are ignored. Ids come from the line
 * number, so both languages must hold the same word on the same line.
 */
function loadWords(locale: Locale): Word[] {
  const file = path.resolve(__dirname, `../../data/words.${locale}.txt`);
  const words: Word[] = [];
  const seen = new Set<string>();
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const [text, ...aliases] = line.split('|').map((part) => part.trim()) as [string, ...string[]];
    const key = toComparable(text);
    if (
      key.length < 3 ||
      seen.has(key) ||
      [text, ...aliases].some((part) => !toComparable(part) || part.length > MAX_WORD_LENGTH)
    ) {
      logger.warn({ locale, line: index + 1 }, 'invalid word skipped');
      continue;
    }
    seen.add(key);
    words.push({ id: `w-${index + 1}`, text, aliases });
  }
  return words;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getWordLibrary(locale: Locale = 'en'): readonly Word[] {
  let words = cache.get(locale);
  if (!words) {
    words = loadWords(locale);
    if (words.length < WORD_CHOICES) throw new Error(`Not enough valid words for locale ${locale}`);
    cache.set(locale, words);
  }
  return words;
}

/** Random words the party has not been offered yet; starts over once they run out. */
export function drawChoices(locale: Locale, seenWordIds: Set<string>): Word[] {
  const library = getWordLibrary(locale);
  let candidates = library.filter((word) => !seenWordIds.has(word.id));
  if (candidates.length < WORD_CHOICES) {
    seenWordIds.clear();
    candidates = [...library];
  }
  const choices: Word[] = [];
  while (choices.length < WORD_CHOICES) {
    const [word] = candidates.splice(Math.floor(Math.random() * candidates.length), 1);
    choices.push(word!);
    seenWordIds.add(word!.id);
  }
  return choices;
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setWordFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
