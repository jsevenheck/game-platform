import { MIN_VOTES_FOR_MAJORITY, POINTS_MAJORITY } from './constants';
import type { RoundResult } from './types';

/** Counts the votes. Everyone who pointed at a most chosen player scores; ties all count. */
export function scoreRound(votes: ReadonlyMap<string, string>): RoundResult {
  const votersByTarget = new Map<string, string[]>();
  for (const [voterId, targetId] of votes) {
    votersByTarget.set(targetId, [...(votersByTarget.get(targetId) ?? []), voterId]);
  }
  const tally = [...votersByTarget]
    .map(([playerId, voterIds]) => ({ playerId, voterIds }))
    .sort((a, b) => b.voterIds.length - a.voterIds.length);
  const most = tally[0]?.voterIds.length ?? 0;
  const majority =
    most >= MIN_VOTES_FOR_MAJORITY ? tally.filter((entry) => entry.voterIds.length === most) : [];
  return {
    tally,
    majorityIds: majority.map((entry) => entry.playerId),
    pointsGained: Object.fromEntries(
      majority.flatMap((entry) => entry.voterIds.map((voterId) => [voterId, POINTS_MAJORITY]))
    ),
  };
}
