import type { PartySession } from './types';

/**
 * What a party has already played in one game (question ids, words, …), so a
 * replay does not repeat known content. Lives in memory next to the party and
 * disappears together with it.
 */
export type PartyMemory = (party: PartySession) => Set<string>;

/** Create the private memory of one game module — call it once per game. */
export function createPartyMemory(): PartyMemory {
  const seenByParty = new WeakMap<PartySession, Set<string>>();
  return (party) => {
    let seen = seenByParty.get(party);
    if (!seen) {
      seen = new Set();
      seenByParty.set(party, seen);
    }
    return seen;
  };
}

function shuffled<T>(items: readonly T[]): T[] {
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }
  return pool;
}

/**
 * Draw `count` random items without repeats, preferring those not in `seen`.
 * When too few new ones are left, the remaining new ones come first, known ones
 * fill up, and the memory starts over. The caller adds an item to `seen` once
 * it is really shown.
 */
export function pickUnseen<T>(
  library: readonly T[],
  count: number,
  seen: Set<string>,
  keyOf: (item: T) => string
): T[] {
  if (count <= 0) return [];
  const fresh = shuffled(library.filter((item) => !seen.has(keyOf(item))));
  if (fresh.length >= count) return fresh.slice(0, count);
  const known = shuffled(library.filter((item) => seen.has(keyOf(item))));
  seen.clear();
  return [...fresh, ...known].slice(0, count);
}
