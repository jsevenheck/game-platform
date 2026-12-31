import { createPartyMemory, pickUnseen } from '../server/party/partyMemory';
import type { PartySession } from '../server/party/types';

const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
const pick = (count: number, seen: Set<string>) =>
  pickUnseen(items, count, seen, (item) => item.id);

describe('createPartyMemory', () => {
  it('keeps one set per party and none across games', () => {
    const first = {} as PartySession;
    const memory = createPartyMemory();
    memory(first).add('a');
    expect([...memory(first)]).toEqual(['a']);
    expect(memory({} as PartySession).size).toBe(0);
    expect(createPartyMemory()(first).size).toBe(0);
  });
});

describe('pickUnseen', () => {
  it('draws distinct items the party has not seen', () => {
    const seen = new Set(['a', 'b']);
    const ids = pick(3, seen).map((item) => item.id);
    expect(ids.sort()).toEqual(['c', 'd', 'e']);
    expect(seen.size).toBe(2);
  });

  it('puts the remaining new items first and starts over when they run out', () => {
    const seen = new Set(['a', 'b', 'c']);
    const ids = pick(4, seen).map((item) => item.id);
    expect(ids.slice(0, 2).sort()).toEqual(['d', 'e']);
    expect(new Set(ids).size).toBe(4);
    expect(seen.size).toBe(0);
  });

  it('returns the whole library when more is asked for, and nothing for zero', () => {
    expect(pick(99, new Set())).toHaveLength(items.length);
    expect(pick(0, new Set(['a']))).toEqual([]);
  });
});
