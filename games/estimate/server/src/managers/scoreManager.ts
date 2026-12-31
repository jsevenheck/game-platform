import { PODIUM_POINTS } from '../../../core/src/constants';
import type { GuessEntry, Scoring } from '../../../core/src/types';

/** Guesses grouped by distance to the answer, closest first; ties share a group. */
function groupByDistance(guesses: GuessEntry[], answer: number): string[][] {
  const distances = guesses
    .filter(({ guess }) => Number.isFinite(guess))
    .map(({ playerId, guess }) => ({ playerId, distance: Math.abs(guess - answer) }))
    .sort((a, b) => a.distance - b.distance);
  // Decimals such as 0.1 + 0.2 must still count as a tie.
  const tolerance =
    Number.EPSILON * Math.max(1, Math.abs(answer), distances.at(-1)?.distance ?? 0) * 8;

  const groups: { distance: number; playerIds: string[] }[] = [];
  for (const { playerId, distance } of distances) {
    const current = groups.at(-1);
    if (current && distance - current.distance <= tolerance) current.playerIds.push(playerId);
    else groups.push({ distance, playerIds: [playerId] });
  }
  return groups.map((group) => group.playerIds);
}

/** The closest guesses; tied players all win. */
export function computeRoundWinners(guesses: GuessEntry[], answer: number): string[] {
  return groupByDistance(guesses, answer)[0] ?? [];
}

/**
 * Points per player for one round. With `podium` a tie shares the better place
 * and uses up the next one: two closest guesses get 3 each, the next one 1.
 */
export function computeRoundPoints(
  guesses: GuessEntry[],
  answer: number,
  scoring: Scoring
): Record<string, number> {
  const points: Record<string, number> = {};
  let place = 0;
  for (const playerIds of groupByDistance(guesses, answer)) {
    const earned = scoring === 'podium' ? (PODIUM_POINTS[place] ?? 0) : place === 0 ? 1 : 0;
    if (earned === 0) break;
    for (const playerId of playerIds) points[playerId] = earned;
    place += playerIds.length;
  }
  return points;
}
