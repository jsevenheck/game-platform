interface PlayerRange {
  minPlayers: number;
  maxPlayers: number;
}

/** How a group size relates to a game: 0 fits, negative = players missing, positive = too many. */
export function playerCountGap({ minPlayers, maxPlayers }: PlayerRange, count: number): number {
  if (count < minPlayers) return count - minPlayers;
  return Math.max(0, count - maxPlayers);
}

/** Every group size at least one of the games supports, ascending. */
export function supportedPlayerCounts(games: readonly PlayerRange[]): number[] {
  const highest = Math.max(0, ...games.map((game) => game.maxPlayers));
  return Array.from({ length: highest }, (_, i) => i + 1).filter((count) =>
    games.some((game) => playerCountGap(game, count) === 0)
  );
}
