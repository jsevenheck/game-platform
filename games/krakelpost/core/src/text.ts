import { MAX_TEXT_LENGTH } from './constants';

/** Control and invisible format characters, except the joiner that emoji need. */
const INVISIBLE = /(?!\u200D)[\p{Cc}\p{Cf}]/gu;

/** Returns the cleaned text, or null when it is empty, too long or has nothing visible. */
export function normalizeText(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > MAX_TEXT_LENGTH) return null;
  const text = value.replace(INVISIBLE, ' ').replace(/\s+/gu, ' ').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(text) ? text : null;
}
