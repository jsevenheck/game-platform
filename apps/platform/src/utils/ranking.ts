/** Competition ranking (1, 2, 2, 4): players with equal points share a rank. */
export function sharedRank(points: number, allPoints: number[]): number {
  return allPoints.filter((other) => other > points).length + 1;
}
