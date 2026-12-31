import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import {
  findClosestPair,
  medianOf,
  pointsForItem,
  readTierList,
  scoreRound,
} from '../core/src/rules';
import type { ServerRoom } from '../core/src/types';
import { buildRoomView } from '../server/src/managers/broadcastManager';
import {
  getStepState,
  nextRound,
  settleRoom,
  skipWaiting,
  startGame,
  submitList,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import { __setTopicFileReaderForTests, getTopicLibrary } from '../server/src/utils/topicLibrary';

const all = (tier: number) => Array.from({ length: 8 }, () => tier);

function makeRoom(playerIds = ['anna', 'ben', 'clara']): ServerRoom {
  const [host, ...guests] = playerIds;
  const room = createRoom(host!, { matchKey: 'match', hostPlayerId: host!, totalRounds: 2 });
  for (const id of guests) attachPlayerToRoom(room, id, id);
  return room;
}

function drop(room: ServerRoom, playerId: string, at: number) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

afterEach(() => {
  __resetRoomStoreForTests();
  __setTopicFileReaderForTests();
});

describe('scoring', () => {
  it('takes the middle placement, also between two tiers', () => {
    expect(medianOf([0, 4, 1])).toBe(1);
    expect(medianOf([0, 0, 1, 4])).toBe(0.5);
    expect(medianOf([3])).toBe(3);
  });

  it('pays by distance and treats both neighbours of a split middle alike', () => {
    expect([0, 1, 2, 3, 4].map((tier) => pointsForItem(tier, 1))).toEqual([1, 2, 1, 0, 0]);
    expect([0, 1, 2, 3, 4].map((tier) => pointsForItem(tier, 1.5))).toEqual([1, 2, 2, 1, 0]);
  });

  it('scores every list and measures the disagreement', () => {
    const result = scoreRound(
      new Map([
        ['a', [4, ...all(0).slice(1)]],
        ['b', all(0)],
        ['c', all(1)],
      ])
    );
    expect(result.pointsGained).toEqual({ a: 14, b: 15, c: 16 - 7 });
    expect(result.items[0]).toEqual({ median: 1, dispute: 4 / 3 });
    expect(result.items[1]!.dispute).toBeCloseTo(1 / 3);
  });

  it('gives nothing for a list without any other list to compare with', () => {
    expect(scoreRound(new Map([['a', all(2)]])).pointsGained).toEqual({ a: 0 });
  });

  it('accepts only complete lists of valid tiers', () => {
    expect(readTierList(all(4))).toEqual(all(4));
    const invalid = [null, 'SABCDSAB', {}, [], all(5), all(-1), all(0.5), [...all(0), 0]];
    for (const value of [...invalid, [...all(0).slice(1), '0'], new Array(8)])
      expect(readTierList(value)).toBeNull();
  });

  it('finds the most similar pair among players who took part often enough', () => {
    const history = [
      new Map([
        ['a', all(0)],
        ['b', all(1)],
        ['c', all(4)],
        ['d', all(4)],
      ]),
      ...[1, 2].map(
        () =>
          new Map([
            ['a', all(2)],
            ['b', all(2)],
            ['c', all(0)],
          ])
      ),
    ];
    expect(findClosestPair(history)).toEqual({ playerIds: ['a', 'b'], percent: 92 });
    expect(findClosestPair([])).toBeNull();
  });
});

describe('match flow', () => {
  it('plays all rounds, adds up points and names the closest pair at the end', () => {
    const room = makeRoom();
    startGame(room);
    for (const round of [1, 2]) {
      expect(room).toMatchObject({ phase: 'ranking', currentRound: round });
      submitList(room, 'anna', round, all(1));
      submitList(room, 'ben', round, all(1));
      settleRoom(room);
      expect(room.phase).toBe('ranking');
      submitList(room, 'clara', round, all(3));
      settleRoom(room);
      expect(room.phase).toBe('reveal');
      expect(buildRoomView(room, 'anna').closestPair).toBeNull();
      nextRound(room);
    }
    expect(room.phase).toBe('ended');
    expect(Object.fromEntries(room.scores)).toEqual({ anna: 32, ben: 32, clara: 0 });
    expect(buildRoomView(room, 'clara').closestPair).toEqual({
      playerIds: ['anna', 'ben'],
      percent: 100,
    });
  });

  it('replaces a list until the reveal and refuses late ones', () => {
    const room = makeRoom();
    startGame(room);
    submitList(room, 'anna', 1, all(0));
    submitList(room, 'anna', 1, all(4));
    expect(buildRoomView(room, 'anna').me.list).toEqual(all(4));
    expect(() => submitList(room, 'anna', 2, all(0))).toThrow('already moved on');
    submitList(room, 'ben', 1, all(0));
    skipWaiting(room, 'ranking', 1);
    expect(() => submitList(room, 'clara', 1, all(0))).toThrow('in phase reveal');
  });

  it('checks settings and the number of players', () => {
    const room = makeRoom();
    for (const rounds of [1, 2.5, 11])
      expect(() => updateSettings(room, rounds)).toThrow('between 2 and 10');
    drop(room, 'ben', Date.now());
    expect(() => startGame(room)).toThrow('Need at least 3 connected players to start');
  });
});

describe('waiting', () => {
  it('gives a dropped player ten seconds and pauses when nobody is connected', () => {
    const room = makeRoom();
    startGame(room);
    submitList(room, 'anna', 1, all(0));
    submitList(room, 'ben', 1, all(0));
    const now = 1_000_000;
    drop(room, 'clara', now);
    expect(getStepState(room, now)).toBe('grace');
    drop(room, 'anna', now);
    drop(room, 'ben', now);
    expect(getStepState(room, now + ABSENT_PLAYER_GRACE_MS)).toBe('open');
    findPlayer(room, 'anna')!.connected = true;
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS);
    expect(room.phase).toBe('reveal');
    expect(room.scores.get('clara')).toBe(0);
  });

  it('lets the host skip idle players after two lists, once per round', () => {
    const room = makeRoom();
    startGame(room);
    submitList(room, 'anna', 1, all(0));
    expect(() => skipWaiting(room, 'ranking', 1)).toThrow('At least 2 players');
    submitList(room, 'ben', 1, all(0));
    skipWaiting(room, 'ranking', 1);
    expect(room.phase).toBe('reveal');
    expect(() => skipWaiting(room, 'ranking', 1)).toThrow('already moved on');
  });
});

it('hides the lists of the others until the reveal', () => {
  const room = makeRoom();
  startGame(room);
  submitList(room, 'ben', 1, all(3));
  const view = buildRoomView(room, 'anna');
  expect(view).toMatchObject({ result: null, me: { list: null } });
  expect(view.players.find((player) => player.id === 'ben')?.isDone).toBe(true);
  expect(JSON.stringify(view)).not.toMatch(/resumeToken|3,3,3/);
});

describe('topic library', () => {
  it('bundles the same topics in both languages', () => {
    const [en, de] = [getTopicLibrary('en'), getTopicLibrary('de')];
    expect(en).toHaveLength(60);
    expect(en.map((topic) => topic.id)).toEqual(de.map((topic) => topic.id));
    for (const library of [en, de])
      expect(new Set(library.map((topic) => topic.title)).size).toBe(library.length);
  });

  it('skips comments and broken lines', () => {
    const good = 'Food,a,b,c,d,e,f,g,h';
    __setTopicFileReaderForTests(
      () =>
        `# note\n${good}\n\nShort,a,b\nTwice,a,a,c,d,e,f,g,h\nLong,${'x'.repeat(29)},b,c,d,e,f,g,h`
    );
    expect(getTopicLibrary('en')).toEqual([
      { id: 't-2', title: 'Food', items: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] },
    ]);
    __setTopicFileReaderForTests(() => '# empty');
    expect(() => getTopicLibrary('de')).toThrow('No valid topics for locale de');
  });
});
