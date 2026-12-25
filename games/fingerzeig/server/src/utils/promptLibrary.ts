import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import type { Prompt } from '../../../core/src/types';

const logger = createComponentLogger('fingerzeig-prompt-library');
const MAX_PROMPT_LENGTH = 160;
type Locale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<Locale, Prompt[]>();

/**
 * One prompt per line; empty lines and lines starting with `#` are ignored. The
 * id is the line number: both locale files hold the same prompt on the same line.
 */
function loadPrompts(locale: Locale): Prompt[] {
  const file = path.resolve(__dirname, `../../data/prompts.${locale}.txt`);
  const prompts: Prompt[] = [];
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;
    if (text.length > MAX_PROMPT_LENGTH) {
      logger.warn({ locale, line: index + 1 }, 'invalid prompt skipped');
      continue;
    }
    prompts.push({ id: `p-${index + 1}`, text });
  }
  return prompts;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getPromptLibrary(locale: Locale = 'en'): readonly Prompt[] {
  let prompts = cache.get(locale);
  if (!prompts) {
    prompts = loadPrompts(locale);
    if (prompts.length === 0) throw new Error(`No valid prompts for locale ${locale}`);
    cache.set(locale, prompts);
  }
  return prompts;
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** Random prompts the party has not played yet. Once those run out, all are available again. */
export function pickPrompts(count: number, locale: Locale, seenPromptIds: Set<string>): Prompt[] {
  const library = getPromptLibrary(locale);
  const unseen = library.filter((prompt) => !seenPromptIds.has(prompt.id));
  if (unseen.length >= count) return shuffle(unseen).slice(0, count);
  seenPromptIds.clear();
  const seen = library.filter((prompt) => !unseen.includes(prompt));
  return [...shuffle(unseen), ...shuffle(seen)].slice(0, count);
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setPromptFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
