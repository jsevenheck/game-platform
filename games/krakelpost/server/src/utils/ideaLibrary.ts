import * as fs from 'fs';
import * as path from 'path';
import { normalizeText } from '../../../core/src/text';

type IdeaLocale = 'en' | 'de';
const cache = new Map<IdeaLocale, readonly string[]>();

/** One sentence per line; throws when the bundled file is missing so the server fails at startup. */
export function getIdeas(locale: IdeaLocale): readonly string[] {
  let ideas = cache.get(locale);
  if (!ideas) {
    const file = path.resolve(__dirname, `../../data/ideas.${locale}.txt`);
    ideas = fs
      .readFileSync(file, 'utf8')
      .split(/\r?\n/u)
      .map(normalizeText)
      .filter((idea): idea is string => idea !== null);
    if (ideas.length === 0) throw new Error(`No valid ideas for locale ${locale}`);
    cache.set(locale, ideas);
  }
  return ideas;
}

export function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
