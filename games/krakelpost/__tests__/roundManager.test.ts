import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { DEADLINE_GRACE_MS, IDEAS_PER_PLAYER } from '../core/src/constants';
import type { ServerRoom } from '../core/src/types';
import { buildChain, buildRoomView } from '../server/src/managers/broadcastManager';
import {
  getTask,
  revealNext,
  settleRoom,
  startGame,
  submitDrawing,
  submitText,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import { getIdeas } from '../server/src/utils/ideaLibrary';

const STROKES = [{ color: 1, brush: 0, points: [1, 2, 3, 4] }];
let now = 1_000_000;

function lobby(count = 4): ServerRoom {
  const room = createRoom('P0', { matchKey: 'match', hostPlayerId: 'p0', locale: 'de' });
  for (let i = 1; i < count; i += 1) attachPlayerToRoom(room, `P${i}`, `p${i}`);
  return room;
}
function started(count = 4): ServerRoom {
  const room = lobby(count);
  startGame(room, now);
  return room;
}
function pass(room: ServerRoom, id: string) {
  if (getTask(room, id)!.kind === 'draw') submitDrawing(room, id, room.step, STROKES);
  else submitText(room, id, room.step, `${id} step ${room.step}`);
}
function passAll(room: ServerRoom, except: string[] = []) {
  for (const id of room.order) if (!except.includes(id)) pass(room, id);
  settleRoom(room, now);
}
function drop(room: ServerRoom, id: string, at = now) {
  Object.assign(findPlayer(room, id)!, { connected: false, disconnectedAt: at });
}

beforeEach(() => {
  now = 1_000_000;
  __resetRoomStoreForTests();
});

describe('settings and start', () => {
  it('validates settings', () => {
    const room = lobby();
    updateSettings(room, { chainLength: 5, drawSeconds: 60 });
    expect(room.settings).toEqual({ chainLength: 5, drawSeconds: 60 });
    for (const chainLength of [2, 13, 4.5])
      expect(() => updateSettings(room, { chainLength, drawSeconds: 60 })).toThrow('Chain length');
    for (const drawSeconds of [0, 45, 210])
      expect(() => updateSettings(room, { chainLength: 5, drawSeconds })).toThrow('Drawing time');
    startGame(room, now);
    expect(() => updateSettings(room, { chainLength: 5, drawSeconds: 60 })).toThrow('in phase');
  });

  it('needs four connected players and leaves out those who left long ago', () => {
    expect(() => startGame(lobby(3), now)).toThrow('Need at least 4');
    __resetRoomStoreForTests();
    const room = lobby(6);
    drop(room, 'p4', now - ABSENT_PLAYER_GRACE_MS);
    drop(room, 'p5', now - 1);
    startGame(room, now);
    expect([...room.order].sort()).toEqual(['p0', 'p1', 'p2', 'p3', 'p5']);
    expect(buildRoomView(room, 'p4', now)).toMatchObject({ isSpectator: true, task: null });
  });

  it('offers a party new ideas in the next match', () => {
    const seenIdeas = new Set<string>();
    const offered = ['one', 'two'].map((matchKey) => {
      const room = createRoom('P0', { matchKey, hostPlayerId: 'p0', locale: 'de', seenIdeas });
      for (let i = 1; i < 4; i += 1) attachPlayerToRoom(room, `P${i}`, `p${i}`);
      startGame(room, now);
      return [...room.ideas.values()].flat();
    });
    expect(new Set(offered.flat()).size).toBe(2 * 4 * IDEAS_PER_PLAYER);
  });

  it('gives every player different ideas, even in a full room', () => {
    const room = started(12);
    const ideas = [...room.ideas.values()];
    expect(ideas.every((list) => list.length === IDEAS_PER_PLAYER)).toBe(true);
    expect(new Set(ideas.flat()).size).toBe(12 * IDEAS_PER_PLAYER);
    expect(getIdeas('en')).toHaveLength(getIdeas('de').length);
  });
});

describe('passing on', () => {
  it.each([4, 5, 12])('shows each of %i players every chain at most once', (count) => {
    const room = started(count);
    room.settings.chainLength = 12;
    while (room.phase === 'playing') passAll(room);
    expect(room.chains).toHaveLength(count);
    for (const [index, chain] of room.chains.entries()) {
      const authors = chain.map((sheet) => sheet.playerId);
      expect(authors[0]).toBe(room.order[index]);
      expect(new Set(authors).size).toBe(authors.length);
      chain.forEach((sheet, i) => expect(sheet.kind).toBe(i % 2 ? 'drawing' : 'text'));
    }
  });

  it('limits the chain to the chosen length', () => {
    const room = lobby(6);
    updateSettings(room, { chainLength: 3, drawSeconds: 90 });
    startGame(room, now);
    while (room.phase === 'playing') passAll(room);
    expect(room.chains.map((chain) => chain.length)).toEqual(Array(6).fill(3));
  });

  it('shows a player only the sheet before their own', () => {
    const room = started();
    passAll(room);
    const [first, second] = room.order as [string, string];
    expect(getTask(room, second)).toEqual({ kind: 'draw', text: `${first} step 0` });
    const view = JSON.stringify(buildRoomView(room, second, now));
    expect(view.match(/step 0/g)).toHaveLength(1);
    passAll(room);
    expect(getTask(room, room.order[2]!)).toEqual({ kind: 'describe', strokes: STROKES });
  });

  it('rejects wrong, repeated, late and foreign sheets', () => {
    const room = started();
    expect(() => submitDrawing(room, 'p0', 0, STROKES)).toThrow('needs a text');
    expect(() => submitText(room, 'p0', 0, ' ')).toThrow('valid text');
    expect(() => submitText(room, 'p0', 1, 'x')).toThrow('already moved on');
    submitText(room, 'p0', 0, 'x');
    expect(() => submitText(room, 'p0', 0, 'y')).toThrow('already submitted');
    expect(() => submitText(room, 'nobody', 0, 'y')).toThrow('not connected');
    passAll(room, ['p0']);
    expect(() => submitText(room, 'p0', 1, 'x')).toThrow('needs a drawing');
    expect(() => submitDrawing(room, 'p0', 1, [])).toThrow('valid drawing');
  });
});

describe('missing players', () => {
  it('starts the chain with an idea and hands the same sheet on when someone is missing', () => {
    const room = started();
    const [first, second, third] = room.order as [string, string, string];
    drop(room, first, now - ABSENT_PLAYER_GRACE_MS);
    drop(room, second, now - ABSENT_PLAYER_GRACE_MS);
    passAll(room, [first, second]);
    const idea = room.ideas.get(first)![0];
    expect(room.chains[0]).toEqual([{ kind: 'text', text: idea, playerId: null }]);
    passAll(room, [first, second]);
    expect(room.chains[0]).toHaveLength(1);
    expect(getTask(room, third)).toEqual({ kind: 'draw', text: idea });
    while (room.phase === 'playing') passAll(room, [first, second]);
    for (const chain of room.chains)
      chain.forEach((sheet, i) => expect(sheet.kind).toBe(i % 2 ? 'drawing' : 'text'));
  });

  it('accepts sheets until shortly after the deadline', () => {
    const room = started();
    const wait = settleRoom(room, now)!;
    expect(wait).toBe(60_000 + DEADLINE_GRACE_MS);
    settleRoom(room, now + wait - 1);
    expect(room.step).toBe(0);
    submitText(room, 'p0', 0, 'just in time');
    settleRoom(room, now + wait);
    expect(room.step).toBe(1);
    expect(room.chains.filter((chain) => chain[0]!.playerId === null)).toHaveLength(3);
  });

  it('times each step by its tasks and takes the longer time when they are mixed', () => {
    const room = lobby();
    updateSettings(room, { chainLength: 4, drawSeconds: 30 });
    startGame(room, now);
    expect(room.deadline).toBe(now + 60_000);
    passAll(room);
    expect(room.deadline).toBe(now + 30_000);
    // One drawing is missing, so one player draws while the others describe.
    drop(room, room.order[0]!, now - ABSENT_PLAYER_GRACE_MS);
    passAll(room, [room.order[0]!]);
    expect(room.order.map((id) => getTask(room, id)!.kind).sort()).toEqual([
      'describe',
      'describe',
      'describe',
      'draw',
    ]);
    expect(room.deadline).toBe(now + 60_000);
  });
});

describe('reveal', () => {
  it('turns over sheet by sheet and ignores double clicks', () => {
    const room = started();
    while (room.phase === 'playing') passAll(room);
    expect(buildRoomView(room, 'p1', now).reveal).toMatchObject({
      chainIndex: 0,
      totalSheets: 4,
      sheets: [{ kind: 'text', authorName: findPlayer(room, room.order[0]!)!.name }],
    });
    revealNext(room, 0, 1);
    expect(() => revealNext(room, 0, 1)).toThrow('already moved on');
    expect(() => buildChain(room, 0)).toThrow('in phase');
    let clicks = 1;
    while (room.phase === 'reveal') {
      revealNext(room, room.revealChain, room.revealedSheets);
      clicks += 1;
    }
    expect(clicks).toBe(16);
    expect(buildChain(room, 3)).toHaveLength(4);
    for (const index of [-1, 4, 0.5]) expect(() => buildChain(room, index)).toThrow('not found');
  });
});
