import {
  MAX_BLUFF_LENGTH,
  POINTS_KNEW_ANSWER,
  POINTS_PER_FOOLED_PLAYER,
  POINTS_TRUTH_VOTE,
} from './constants';
import type { Question, RoundResult, ServerOption } from './types';

type Locale = 'en' | 'de';

/** Control characters, zero-width characters and bidi overrides. */
const INVISIBLE = /[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/gu;
const LEADING_ARTICLE: Record<Locale, RegExp> = {
  de: /^(?:der|die|das|den|dem|ein|eine|einen|einem|einer) (?=\S)/iu,
  en: /^(?:the|a|an) (?=\S)/iu,
};

function tidy(value: string): string {
  return value
    .normalize('NFKC')
    .replace(INVISIBLE, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(/^["'„“”‚‘’«»\s]+/u, '')
    .replace(/["'„“”‚‘’«».!?…\s]+$/u, '');
}

/**
 * Brings bluffs and real answers into the same shape, so that a leading
 * article, quotation marks or a final full stop never give the real answer away.
 */
export function formatAnswer(value: string, locale: Locale): string {
  const text = tidy(value).replace(LEADING_ARTICLE[locale], '');
  return text.charAt(0).toLocaleUpperCase('und') + text.slice(1);
}

/** Comparison key: ignores case, punctuation, accents, umlaut spelling and a leading article. */
export function answerKey(value: string): string {
  return tidy(value)
    .toLocaleLowerCase('und')
    .replace(/ä/gu, 'ae')
    .replace(/ö/gu, 'oe')
    .replace(/ü/gu, 'ue')
    .replace(/ß/gu, 'ss')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/(?<=\d)[.,'](?=\d{3}(?!\d))/gu, '')
    .replace(/['’]/gu, '')
    .replace(/\p{P}/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .replace(LEADING_ARTICLE.de, '')
    .replace(LEADING_ARTICLE.en, '');
}

/** Returns the bluff as it will be shown, or null when it is empty, too long or only punctuation. */
export function normalizeBluff(value: unknown, locale: Locale): string | null {
  if (typeof value !== 'string' || value.length > MAX_BLUFF_LENGTH) return null;
  const text = formatAnswer(value, locale);
  return text.length <= MAX_BLUFF_LENGTH && answerKey(text).length > 0 ? text : null;
}

export function isRealAnswer(question: Question, text: string): boolean {
  const key = answerKey(text);
  return [question.answer, ...question.aliases].some((answer) => answerKey(answer) === key);
}

/** Merges bluffs with the same meaningful text and adds the real answer. Not shuffled. */
export function buildOptions(
  question: Question,
  bluffs: Iterable<[playerId: string, text: string]>
): Omit<ServerOption, 'id'>[] {
  const byKey = new Map<string, Omit<ServerOption, 'id'>>();
  for (const [playerId, text] of bluffs) {
    const key = answerKey(text);
    const existing = byKey.get(key);
    if (existing) existing.authorIds.push(playerId);
    else byKey.set(key, { text, isTruth: false, authorIds: [playerId] });
  }
  return [{ text: question.answer, isTruth: true, authorIds: [] }, ...byKey.values()];
}

export function scoreRound(
  options: ServerOption[],
  votes: ReadonlyMap<string, string>,
  knewAnswerIds: Iterable<string>
): RoundResult {
  const pointsGained: Record<string, number> = {};
  const add = (playerId: string, points: number) => {
    pointsGained[playerId] = (pointsGained[playerId] ?? 0) + points;
  };
  const knew = [...knewAnswerIds];
  for (const playerId of knew) add(playerId, POINTS_KNEW_ANSWER);

  const revealed = options.map((option) => {
    const voterIds = [...votes].filter(([, id]) => id === option.id).map(([voterId]) => voterId);
    if (option.isTruth) {
      for (const voterId of voterIds) add(voterId, POINTS_TRUTH_VOTE);
    } else if (voterIds.length > 0) {
      for (const authorId of option.authorIds)
        add(authorId, voterIds.length * POINTS_PER_FOOLED_PLAYER);
    }
    return { ...option, authorIds: [...option.authorIds], voterIds };
  });
  // The real answer first, then the bluffs that fooled the most players.
  revealed.sort(
    (a, b) => Number(b.isTruth) - Number(a.isTruth) || b.voterIds.length - a.voterIds.length
  );
  return { options: revealed, knewAnswerIds: knew, pointsGained };
}
