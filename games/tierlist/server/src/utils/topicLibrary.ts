import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import { ITEMS_PER_TOPIC } from '../../../core/src/constants';
import type { Topic } from '../../../core/src/types';

const logger = createComponentLogger('tierlist-topic-library');
const MAX_TITLE_LENGTH = 60;
const MAX_ITEM_LENGTH = 28;
type Locale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<Locale, Topic[]>();

/** One topic per line: `title,item 1,…,item 8`, without quotes or further commas. */
function parseTopic(line: string): Omit<Topic, 'id'> | null {
  const [title, ...items] = line.split(',').map((cell) => cell.trim());
  if (!title || title.length > MAX_TITLE_LENGTH) return null;
  if (items.length !== ITEMS_PER_TOPIC || new Set(items).size !== items.length) return null;
  if (items.some((item) => !item || item.length > MAX_ITEM_LENGTH)) return null;
  return { title, items };
}

/**
 * Empty lines and lines starting with `#` are ignored. The id is the line
 * number: both locale files hold the same topic on the same line.
 */
function loadTopics(locale: Locale): Topic[] {
  const file = path.resolve(__dirname, `../../data/topics.${locale}.csv`);
  const topics: Topic[] = [];
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const topic = parseTopic(line);
    if (!topic) {
      logger.warn({ locale, line: index + 1 }, 'invalid topic skipped');
      continue;
    }
    topics.push({ id: `t-${index + 1}`, ...topic });
  }
  return topics;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getTopicLibrary(locale: Locale = 'en'): readonly Topic[] {
  let topics = cache.get(locale);
  if (!topics) {
    topics = loadTopics(locale);
    if (topics.length === 0) throw new Error(`No valid topics for locale ${locale}`);
    cache.set(locale, topics);
  }
  return topics;
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setTopicFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
