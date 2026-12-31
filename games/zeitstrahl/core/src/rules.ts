import { POINTS_EXACT, POINTS_NEAR } from './constants';
import type { RoundResult } from './types';

/** The gap an event of this year belongs in: one per event that is earlier. */
export function gapForYear(timeline: readonly { year: number }[], year: number): number {
  return timeline.filter((event) => event.year < year).length;
}

export function pointsForGap(picked: number, correct: number): number {
  const distance = Math.abs(picked - correct);
  if (distance === 0) return POINTS_EXACT;
  return distance === 1 ? POINTS_NEAR : 0;
}

export function scoreRound(
  timeline: readonly { year: number }[],
  year: number,
  picks: ReadonlyMap<string, { gap: number }>
): RoundResult {
  const gap = gapForYear(timeline, year);
  return {
    year,
    gap,
    picks: Object.fromEntries([...picks].map(([id, pick]) => [id, pick.gap])),
    pointsGained: Object.fromEntries(
      [...picks].map(([id, pick]) => [id, pointsForGap(pick.gap, gap)])
    ),
  };
}
