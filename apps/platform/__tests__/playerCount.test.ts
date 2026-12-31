import { describe, expect, it } from 'vitest';
import { playerCountGap, supportedPlayerCounts } from '../src/composables/playerCount';

describe('player count', () => {
  const small = { minPlayers: 2, maxPlayers: 3 };
  const large = { minPlayers: 5, maxPlayers: 6 };

  it('reports missing and surplus players', () => {
    expect([1, 2, 3, 4, 6].map((count) => playerCountGap(small, count))).toEqual([-1, 0, 0, 1, 3]);
  });

  it('offers only group sizes that have a game', () => {
    expect(supportedPlayerCounts([large, small])).toEqual([2, 3, 5, 6]);
    expect(supportedPlayerCounts([])).toEqual([]);
  });
});
