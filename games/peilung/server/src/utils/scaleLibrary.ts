import * as fs from 'fs';
import * as path from 'path';
import { createComponentLogger } from '../../../../../apps/platform/server/logging/logger';
import type { Scale } from '../../../core/src/types';

const logger = createComponentLogger('peilung-scale-library');
const MAX_POLE_LENGTH = 40;
type Locale = 'en' | 'de';
type FileReader = (filePath: string, encoding: 'utf8') => string;

const readFromDisk: FileReader = (filePath, encoding) => fs.readFileSync(filePath, encoding);
let fileReader = readFromDisk;
const cache = new Map<Locale, Scale[]>();

/**
 * One scale per line: `left,right`. Empty lines and lines starting with `#` are
 * ignored. The id is the line number: both locale files hold the same scale on
 * the same line.
 */
function loadScales(locale: Locale): Scale[] {
  const file = path.resolve(__dirname, `../../data/scales.${locale}.csv`);
  const scales: Scale[] = [];
  const lines = fileReader(file, 'utf8')
    .replace(/^\uFEFF/u, '')
    .split(/\r?\n/u);
  for (const [index, line] of lines.entries()) {
    if (!line.trim() || line.startsWith('#')) continue;
    const poles = line.split(',').map((pole) => pole.trim());
    if (poles.length !== 2 || poles.some((pole) => !pole || pole.length > MAX_POLE_LENGTH)) {
      logger.warn({ locale, line: index + 1 }, 'invalid scale skipped');
      continue;
    }
    scales.push({ id: `s-${index + 1}`, left: poles[0]!, right: poles[1]! });
  }
  return scales;
}

/** Throws when the bundled file is missing; `register` calls this at startup to fail early. */
export function getScaleLibrary(locale: Locale = 'en'): readonly Scale[] {
  let scales = cache.get(locale);
  if (!scales) {
    scales = loadScales(locale);
    if (scales.length === 0) throw new Error(`No valid scales for locale ${locale}`);
    cache.set(locale, scales);
  }
  return scales;
}

/** A random scale the party has not played yet; starts over once all were played. */
export function drawScale(locale: Locale, seenScaleIds: Set<string>): Scale {
  const library = getScaleLibrary(locale);
  let candidates = library.filter((scale) => !seenScaleIds.has(scale.id));
  if (candidates.length === 0) {
    seenScaleIds.clear();
    candidates = [...library];
  }
  const scale = candidates[Math.floor(Math.random() * candidates.length)]!;
  seenScaleIds.add(scale.id);
  return scale;
}

/** Test-only: replace the file reader (or restore it) and drop the cache. */
export function __setScaleFileReaderForTests(reader: FileReader = readFromDisk): void {
  fileReader = reader;
  cache.clear();
}
