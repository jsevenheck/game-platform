import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { scoreRound } from '../core/src/rules';
import type { ServerRoom } from '../core/src/types';
import { buildRoomView } from '../server/src/managers/broadcastManager';
import {
  getStepState,
  nextRound,
  settleRoom,
  skipWaiting,
  startGame,
  submitVote,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import {
  __setPromptFileReaderForTests,
  getPromptLibrary,
  pickPrompts,
} from '../server/src/utils/promptLibrary';

function makeRoom(playerIds = ['anna', 'ben', 'clara']): ServerRoom {
  const [host, ...guests] = playerIds;
  const room = createRoom(host!, { matchKey: 'match', hostPlayerId: host!, totalRounds: 3 });
  for (const id of guests) attachPlayerToRoom(room, id, id);
  return room;
}

function drop(room: ServerRoom, playerId: string, at: number) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

afterEach(() => {
  __resetRoomStoreForTests();
  __setPromptFileReaderForTests();
});

describe('scoring', () => {
  it('pays everyone who pointed at the most chosen player', () => {
    const result = scoreRound(
      new Map([
        ['a', 'c'],
        ['b', 'c'],
        ['c', 'a'],
      ])
    );
    expect(result.tally[0]).toEqual({ playerId: 'c', voterIds: ['a', 'b'] });
    expect(result.majorityIds).toEqual(['c']);
    expect(result.pointsGained).toEqual({ a: 1, b: 1 });
  });

  it('counts every tied target, but nobody when all votes differ', () => {
    const tie = scoreRound(
      new Map([
        ['a', 'c'],
        ['b', 'c'],
        ['c', 'a'],
        ['d', 'a'],
        ['e', 'e'],
      ])
    );
    expect([...tie.majorityIds].sort()).toEqual(['a', 'c']);
    expect(Object.keys(tie.pointsGained).sort()).toEqual(['a', 'b', 'c', 'd']);
    const split = scoreRound(
      new Map([
        ['a', 'b'],
        ['b', 'c'],
      ])
    );
    expect(split).toMatchObject({ majorityIds: [], pointsGained: {} });
    expect(scoreRound(new Map())).toEqual({ tally: [], majorityIds: [], pointsGained: {} });
  });
});

describe('match flow', () => {
  it('plays all rounds and adds up points and votes received', () => {
    const room = makeRoom();
    startGame(room);
    for (const round of [1, 2, 3]) {
      expect(room).toMatchObject({ phase: 'voting', currentRound: round });
      submitVote(room, 'anna', round, 'clara');
      submitVote(room, 'ben', round, 'clara');
      settleRoom(room);
      expect(room.phase).toBe('voting');
      submitVote(room, 'clara', round, 'clara');
      settleRoom(room);
      expect(room.phase).toBe('reveal');
      expect(room.votesReceived.get('clara')).toBe(3 * round);
      nextRound(room);
    }
    expect(room.phase).toBe('ended');
    expect([...room.scores.values()]).toEqual([3, 3, 3]);
  });

  it('lets players change their mind until the reveal', () => {
    const room = makeRoom();
    startGame(room);
    submitVote(room, 'anna', 1, 'ben');
    submitVote(room, 'anna', 1, 'clara');
    expect(buildRoomView(room, 'anna').me.targetId).toBe('clara');
    submitVote(room, 'ben', 1, 'clara');
    submitVote(room, 'clara', 1, 'ben');
    settleRoom(room);
    expect(() => submitVote(room, 'anna', 1, 'ben')).toThrow('Cannot submit vote in phase reveal');
  });

  it('rejects unknown targets, late taps and bad settings', () => {
    const room = makeRoom();
    for (const rounds of [2, 3.5, 21])
      expect(() => updateSettings(room, rounds)).toThrow('between 3 and 20');
    startGame(room);
    expect(() => submitVote(room, 'anna', 1, '__proto__')).toThrow('Unknown player');
    expect(() => submitVote(room, 'anna', 0, 'ben')).toThrow('already moved on');
    expect(() => updateSettings(room, 5)).toThrow('Cannot change settings');
  });

  it('needs three connected players', () => {
    const room = makeRoom();
    drop(room, 'ben', Date.now());
    expect(() => startGame(room)).toThrow('Need at least 3 connected players to start');
  });
});

describe('waiting', () => {
  it('gives a dropped player ten seconds and pauses when nobody is connected', () => {
    const room = makeRoom();
    startGame(room);
    submitVote(room, 'anna', 1, 'clara');
    submitVote(room, 'ben', 1, 'clara');
    const now = 1_000_000;
    drop(room, 'clara', now);
    expect(getStepState(room, now)).toBe('grace');
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS - 1);
    expect(room.phase).toBe('voting');
    drop(room, 'anna', now);
    drop(room, 'ben', now);
    expect(getStepState(room, now + ABSENT_PLAYER_GRACE_MS)).toBe('open');
    findPlayer(room, 'anna')!.connected = true;
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS);
    expect(room.phase).toBe('reveal');
  });

  it('lets the host skip idle players after two votes, once per round', () => {
    const room = makeRoom();
    startGame(room);
    submitVote(room, 'anna', 1, 'clara');
    expect(() => skipWaiting(room, 'voting', 1)).toThrow('At least 2 players');
    submitVote(room, 'ben', 1, 'clara');
    skipWaiting(room, 'voting', 1);
    expect(room.phase).toBe('reveal');
    expect(() => skipWaiting(room, 'voting', 1)).toThrow('already moved on');
  });
});

it('hides who voted for whom until the reveal', () => {
  const room = makeRoom();
  startGame(room);
  submitVote(room, 'ben', 1, 'clara');
  const view = buildRoomView(room, 'anna');
  expect(view).toMatchObject({ result: null, me: { targetId: null } });
  expect(view.players.find((player) => player.id === 'ben')?.isDone).toBe(true);
  expect(view.scores.every((score) => score.votesReceived === 0)).toBe(true);
  expect(JSON.stringify(view)).not.toMatch(/resumeToken|votes"/);
});

describe('prompt library', () => {
  it('bundles the same number of unique prompts in both languages', () => {
    const [en, de] = [getPromptLibrary('en'), getPromptLibrary('de')];
    expect(en.length).toBeGreaterThanOrEqual(80);
    expect(en.map((prompt) => prompt.id)).toEqual(de.map((prompt) => prompt.id));
    for (const library of [en, de])
      expect(new Set(library.map((prompt) => prompt.text)).size).toBe(library.length);
  });

  it('skips comments and overlong lines and prefers unseen prompts', () => {
    __setPromptFileReaderForTests(() => `# note\nOne?\n\n${'x'.repeat(161)}\nTwo?\nThree?\n`);
    expect(getPromptLibrary('en').map((prompt) => prompt.text)).toEqual(['One?', 'Two?', 'Three?']);
    expect(pickPrompts(1, 'en', new Set(['p-2', 'p-5'])).map((p) => p.text)).toEqual(['Three?']);
    const seen = new Set(['p-2', 'p-5']);
    expect(pickPrompts(3, 'en', seen)[0]!.text).toBe('Three?');
    expect(seen.size).toBe(0);
  });

  it('fails early when a file has no prompts', () => {
    __setPromptFileReaderForTests(() => '# empty');
    expect(() => getPromptLibrary('de')).toThrow('No valid prompts for locale de');
  });
});
