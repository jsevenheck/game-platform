import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { MIN_RESUME_MS } from '../core/src/constants';
import { gapForYear, scoreRound } from '../core/src/rules';
import type { ServerRoom } from '../core/src/types';
import { buildRoomView } from '../server/src/managers/broadcastManager';
import {
  nextRound,
  placeEvent,
  resumeClock,
  settleRoom,
  skipWaiting,
  startGame,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import {
  __setEventFileReaderForTests,
  getEventLibrary,
  pickEvents,
} from '../server/src/utils/eventLibrary';

const NOW = 1_000_000;

function makeRoom(answerSeconds = 0): ServerRoom {
  const room = createRoom('anna', {
    matchKey: 'match',
    hostPlayerId: 'anna',
    totalRounds: 4,
    answerSeconds,
  });
  attachPlayerToRoom(room, 'ben', 'ben');
  return room;
}

const correctGap = (room: ServerRoom) => gapForYear(room.timeline, room.event!.year);

function drop(room: ServerRoom, playerId: string, at: number) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

afterEach(() => {
  __resetRoomStoreForTests();
  __setEventFileReaderForTests();
});

describe('scoring', () => {
  const timeline = [{ year: -44 }, { year: 1500 }, { year: 1900 }];

  it('finds the gap, also at both ends and before Christ', () => {
    expect([-100, 800, 1700, 2000].map((year) => gapForYear(timeline, year))).toEqual([0, 1, 2, 3]);
  });

  it('pays the right gap and its neighbours', () => {
    const picks = new Map([0, 1, 2, 3].map((gap) => [`p${gap}`, { gap }]));
    expect(scoreRound(timeline, 1700, picks)).toEqual({
      year: 1700,
      gap: 2,
      picks: { p0: 0, p1: 1, p2: 2, p3: 3 },
      pointsGained: { p0: 0, p1: 1, p2: 2, p3: 1 },
    });
  });
});

describe('match flow', () => {
  it('grows a sorted timeline and counts points and hits', () => {
    const room = makeRoom();
    startGame(room, NOW);
    for (const round of [1, 2, 3, 4]) {
      expect(room).toMatchObject({ phase: 'placing', currentRound: round, deadline: null });
      expect(room.timeline).toHaveLength(2 + round);
      const gap = correctGap(room);
      placeEvent(room, 'anna', round, gap, true);
      expect(settleRoom(room, NOW)).toBeNull();
      expect(room.phase).toBe('placing');
      placeEvent(room, 'ben', round, gap === 0 ? 1 : gap - 1, true);
      settleRoom(room, NOW);
      expect(room.phase).toBe('reveal');
      nextRound(room, NOW);
    }
    expect(room.phase).toBe('ended');
    const years = room.timeline.map((event) => event.year);
    expect(years).toHaveLength(7);
    expect(years).toEqual([...years].sort((a, b) => a - b));
    expect(buildRoomView(room, 'anna').scores).toMatchObject([
      { points: 8, hits: 4 },
      { points: 4, hits: 0 },
    ]);
  });

  it('lets players change their mind, which takes back the confirmation', () => {
    const room = makeRoom();
    startGame(room, NOW);
    placeEvent(room, 'anna', 1, 0, true);
    placeEvent(room, 'anna', 1, 2, false);
    const view = buildRoomView(room, 'anna', NOW);
    expect(view.me.gap).toBe(2);
    expect(view.players[0]!.isDone).toBe(false);
  });

  it('rejects unknown gaps, late taps and bad settings', () => {
    const room = makeRoom();
    for (const rounds of [3, 4.5, 13])
      expect(() => updateSettings(room, rounds, 30)).toThrow('between 4 and 12');
    expect(() => updateSettings(room, 8, 7)).toThrow('Unknown time limit');
    startGame(room, NOW);
    for (const gap of [-1, 4, 0.5])
      expect(() => placeEvent(room, 'anna', 1, gap, true)).toThrow('Unknown gap');
    expect(() => placeEvent(room, 'anna', 2, 0, true)).toThrow('already moved on');
    expect(() => updateSettings(room, 8, 30)).toThrow('Cannot change settings');
  });
});

describe('clock and waiting', () => {
  it('reveals when the time is up and counts an unconfirmed choice', () => {
    const room = makeRoom(30);
    startGame(room, NOW);
    placeEvent(room, 'anna', 1, correctGap(room), false);
    expect(settleRoom(room, NOW + 10_000)).toBe(20_000);
    expect(buildRoomView(room, 'ben', NOW + 10_000).remainingMs).toBe(20_000);
    expect(settleRoom(room, NOW + 30_000)).toBeNull();
    expect(room.phase).toBe('reveal');
    expect(room.scores.get('anna')).toBe(2);
    expect(room.scores.get('ben')).toBe(0);
    expect(buildRoomView(room, 'ben').remainingMs).toBeNull();
  });

  it('pauses while nobody is connected and leaves time after the return', () => {
    const room = makeRoom(30);
    startGame(room, NOW);
    drop(room, 'anna', NOW);
    drop(room, 'ben', NOW);
    expect(settleRoom(room, NOW + 60_000)).toBeNull();
    expect(room.phase).toBe('placing');
    resumeClock(room, NOW + 60_000);
    findPlayer(room, 'anna')!.connected = true;
    expect(settleRoom(room, NOW + 60_000)).toBe(MIN_RESUME_MS);
  });

  it('gives a dropped player ten seconds', () => {
    const room = makeRoom();
    startGame(room, NOW);
    placeEvent(room, 'anna', 1, 0, true);
    drop(room, 'ben', NOW);
    expect(settleRoom(room, NOW)).toBe(ABSENT_PLAYER_GRACE_MS);
    settleRoom(room, NOW + ABSENT_PLAYER_GRACE_MS);
    expect(room.phase).toBe('reveal');
  });

  it('lets the host skip once somebody has confirmed', () => {
    const room = makeRoom();
    startGame(room, NOW);
    placeEvent(room, 'anna', 1, 0, false);
    expect(() => skipWaiting(room, 'placing', 1)).toThrow('At least one player');
    placeEvent(room, 'anna', 1, 0, true);
    skipWaiting(room, 'placing', 1);
    expect(room.phase).toBe('reveal');
    expect(() => skipWaiting(room, 'placing', 1)).toThrow('already moved on');
  });
});

it('hides the year and the choices of the others until the reveal', () => {
  const room = makeRoom();
  startGame(room, NOW);
  room.event = { id: 'e-secret', year: 1234, text: 'Something happens' };
  placeEvent(room, 'ben', 1, 3, true);
  const view = buildRoomView(room, 'anna');
  expect(view).toMatchObject({ eventText: 'Something happens', result: null, me: { gap: null } });
  expect(JSON.stringify(view)).not.toMatch(/1234|e-secret|resumeToken|picks/);
});

describe('event library', () => {
  it('bundles the same events and years in both languages', () => {
    const [en, de] = [getEventLibrary('en'), getEventLibrary('de')];
    expect(en.length).toBeGreaterThanOrEqual(150);
    expect(en.map(({ id, year }) => [id, year])).toEqual(de.map(({ id, year }) => [id, year]));
    for (const library of [en, de])
      expect(new Set(library.map((event) => event.text)).size).toBe(library.length);
  });

  it('never gives the year away in the text', () => {
    for (const event of [...getEventLibrary('en'), ...getEventLibrary('de')])
      expect(event.text).not.toMatch(/\d{3}/);
  });

  it('skips comments and broken lines', () => {
    __setEventFileReaderForTests(
      () => `# note\n-44,Caesar, murdered\n\n0,No year zero\nsoon,No year\n1900,${'x'.repeat(101)}`
    );
    expect(getEventLibrary('en')).toEqual([{ id: 'e-2', year: -44, text: 'Caesar, murdered' }]);
    __setEventFileReaderForTests(() => '# empty');
    expect(() => getEventLibrary('de')).toThrow('No valid events for locale de');
  });

  it('keeps the years of a match apart and prefers unseen events', () => {
    for (let run = 0; run < 50; run += 1) {
      const years = pickEvents(15, 'en', new Set())
        .map((event) => event.year)
        .sort((a, b) => a - b);
      expect(years).toHaveLength(15);
      expect(years.every((year, i) => i === 0 || year - years[i - 1]! >= 2)).toBe(true);
    }
    __setEventFileReaderForTests(() => '1900,a\n1901,b\n1950,c\n1990,d');
    expect(pickEvents(1, 'en', new Set(['e-1', 'e-2', 'e-3'])).map((e) => e.text)).toEqual(['d']);
    const seen = new Set(['e-3']);
    expect(pickEvents(3, 'en', seen)).toHaveLength(3);
    expect(seen.size).toBe(0);
    expect(pickEvents(4, 'en', new Set())).toHaveLength(3);
  });
});
