import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import { pickUnseen } from '../../../../../apps/platform/server/party/partyMemory';
import { MIN_YEARS_APART } from '../../../core/src/constants';
import type { TimelineEvent } from '../../../core/src/types';

const logger = createComponentLogger('zeitstrahl-event-library');
const MAX_TEXT_LENGTH = 100;
const MIN_YEAR = -3000;
const MAX_YEAR = 2100;
type Locale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<Locale, TimelineEvent[]>();

/** One event per line: `year,text`. The text may contain commas; BC years are negative. */
function parseEvent(line: string): Omit<TimelineEvent, 'id'> | null {
  const match = /^(-?\d{1,4}),(.+)$/u.exec(line.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const text = match[2]!.trim();
  if (year === 0 || year < MIN_YEAR || year > MAX_YEAR) return null;
  return text && text.length <= MAX_TEXT_LENGTH ? { year, text } : null;
}

/**
 * Empty lines and lines starting with `#` are ignored. The id is the line
 * number: both locale files hold the same event on the same line.
 */
function loadEvents(locale: Locale): TimelineEvent[] {
  const file = path.resolve(__dirname, `../../data/events.${locale}.csv`);
  const events: TimelineEvent[] = [];
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const event = parseEvent(line);
    if (!event) {
      logger.warn({ locale, line: index + 1 }, 'invalid event skipped');
      continue;
    }
    events.push({ id: `e-${index + 1}`, ...event });
  }
  return events;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getEventLibrary(locale: Locale = 'en'): readonly TimelineEvent[] {
  let events = cache.get(locale);
  if (!events) {
    events = loadEvents(locale);
    if (events.length === 0) throw new Error(`No valid events for locale ${locale}`);
    cache.set(locale, events);
  }
  return events;
}

const idOf = (event: TimelineEvent) => event.id;

/**
 * Random events whose years are all clearly apart, new ones first. When too few
 * new ones fit, known ones fill up and the memory starts over.
 */
export function pickEvents(count: number, locale: Locale, seen: Set<string>): TimelineEvent[] {
  const library = getEventLibrary(locale);
  const fresh = library.filter((event) => !seen.has(event.id));
  const known = library.filter((event) => seen.has(event.id));
  const picked: TimelineEvent[] = [];
  for (const pool of [fresh, known]) {
    if (picked.length >= count) break;
    if (pool === known) seen.clear();
    for (const event of pickUnseen(pool, pool.length, new Set(), idOf)) {
      if (picked.length >= count) break;
      if (picked.every((other) => Math.abs(other.year - event.year) >= MIN_YEARS_APART))
        picked.push(event);
    }
  }
  return picked;
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setEventFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
