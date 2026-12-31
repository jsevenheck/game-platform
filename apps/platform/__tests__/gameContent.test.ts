import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { toComparable } from '../server/party/guessMatch';

const LOCALES = ['de', 'en'] as const;

/** Bundled content that is translated line by line, so both files must stay in step. */
const PARALLEL_FILES = [
  'bluff-quiz/server/data/numbers.*.csv',
  'bluff-quiz/server/data/questions.*.csv',
  'estimate/server/data/questions.*.csv',
  'fingerzeig/server/data/prompts.*.txt',
  'krakelpost/server/data/ideas.*.txt',
  'kritzelagent/server/data/topics.*.csv',
  'peilung/server/data/scales.*.csv',
  'zeitstrahl/server/data/events.*.csv',
];

function readLines(file: string, locale: string): string[] {
  const path = resolve(__dirname, '../../../games', file.replace('*', locale));
  return readFileSync(path, 'utf8')
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'));
}

function duplicates(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) !== index);
}

describe('bundled game content', () => {
  it.each(PARALLEL_FILES)('%s has the same number of unique lines per language', (file) => {
    const [de, en] = LOCALES.map((locale) => readLines(file, locale));
    expect(de!.length).toBe(en!.length);
    for (const lines of [de!, en!])
      expect(duplicates(lines.map((line) => line.toLowerCase()))).toEqual([]);
  });

  it.each(['bluff-quiz/server/data/numbers.*.csv', 'estimate/server/data/questions.*.csv'])(
    '%s has the same answers in both languages',
    (file) => {
      const [de, en] = LOCALES.map((locale) =>
        readLines(file, locale).map((line) => line.slice(line.lastIndexOf(',') + 1))
      );
      expect(de).toEqual(en);
    }
  );

  it('dates every Zeitstrahl event the same in both languages', () => {
    const [de, en] = LOCALES.map((locale) =>
      readLines('zeitstrahl/server/data/events.*.csv', locale).map((line) => line.split(',')[0])
    );
    expect(de).toEqual(en);
  });

  it.each(LOCALES)('Wortsperre (%s) never forbids a part of the term itself', (locale) => {
    const cards = readLines('wortsperre/server/data/cards.*.csv', locale).map((line) =>
      line.split(',')
    );
    expect(duplicates(cards.map(([term]) => toComparable(term!)))).toEqual([]);
    const broken = cards.filter(([term, ...forbidden]) => {
      const secret = toComparable(term!);
      return (
        forbidden.length !== 5 ||
        new Set(forbidden.map(toComparable)).size !== 5 ||
        forbidden.some((word) => secret.includes(toComparable(word)))
      );
    });
    expect(broken).toEqual([]);
  });
});
