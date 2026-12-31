import { ITEMS_PER_TOPIC, POINTS_EXACT, POINTS_NEAR, TIERS } from './constants';
import type { ClosestPair, RoundResult } from './types';

type Lists = ReadonlyMap<string, readonly number[]>;

/** Accepts only a complete list: one valid tier index per item. */
export function readTierList(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length !== ITEMS_PER_TOPIC) return null;
  const isTier = (tier: unknown) =>
    Number.isInteger(tier) && (tier as number) >= 0 && (tier as number) < TIERS.length;
  const list = [...value];
  return list.every(isTier) ? (list as number[]) : null;
}

export function medianOf(tiers: readonly number[]): number {
  const sorted = [...tiers].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return (sorted[Math.ceil(middle) - 1]! + sorted[Math.floor(middle)]!) / 2;
}

/** A middle between two tiers (x.5) counts as a match for both of them. */
export function pointsForItem(tier: number, median: number): number {
  const distance = Math.abs(tier - median);
  if (distance < 1) return POINTS_EXACT;
  return distance < 2 ? POINTS_NEAR : 0;
}

/** Compares every list with the middle of all lists. A single list scores nothing. */
export function scoreRound(lists: Lists): RoundResult {
  const all = [...lists.values()];
  const items = Array.from({ length: ITEMS_PER_TOPIC }, (_, index) => {
    const tiers = all.map((list) => list[index]!);
    const median = medianOf(tiers);
    const dispute = tiers.reduce((sum, tier) => sum + Math.abs(tier - median), 0) / tiers.length;
    return { median, dispute };
  });
  return {
    items,
    lists: Object.fromEntries([...lists].map(([id, list]) => [id, [...list]])),
    pointsGained: Object.fromEntries(
      [...lists].map(([id, list]) => [
        id,
        lists.size < 2
          ? 0
          : list.reduce((sum, tier, index) => sum + pointsForItem(tier, items[index]!.median), 0),
      ])
    ),
  };
}

/**
 * The pair with the most similar lists. Only pairs who both took part in at
 * least half of the rounds count, so one lucky round does not decide.
 */
export function findClosestPair(history: readonly Lists[]): ClosestPair | null {
  const ids = [...new Set(history.flatMap((lists) => [...lists.keys()]))];
  let best: ClosestPair | null = null;
  for (const [index, a] of ids.entries()) {
    for (const b of ids.slice(index + 1)) {
      const shared = history.filter((lists) => lists.has(a) && lists.has(b));
      if (shared.length === 0 || shared.length * 2 < history.length) continue;
      const distances = shared.flatMap((lists) =>
        lists.get(a)!.map((tier, item) => Math.abs(tier - lists.get(b)![item]!))
      );
      const average = distances.reduce((sum, value) => sum + value, 0) / distances.length;
      const percent = Math.round((1 - average / (TIERS.length - 1)) * 100);
      if (!best || percent > best.percent) best = { playerIds: [a, b], percent };
    }
  }
  return best;
}
