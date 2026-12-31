import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import {
  containsNumber,
  normalizeClue,
  pickTarget,
  pointsForGuess,
  scoreTurn,
} from '../core/src/rules';
import type { ServerRoom } from '../core/src/types';
import { buildRoomView } from '../server/src/managers/broadcastManager';
import {
  getStepState,
  nextRound,
  settleRoom,
  skipWaiting,
  startGame,
  submitClue,
  submitGuess,
  swapScale,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import {
  __setScaleFileReaderForTests,
  drawScale,
  getScaleLibrary,
} from '../server/src/utils/scaleLibrary';

function makeRoom(playerIds = ['anna', 'ben', 'clara']): ServerRoom {
  const [host, ...guests] = playerIds;
  const room = createRoom(host!, { matchKey: 'match', hostPlayerId: host! });
  for (const id of guests) attachPlayerToRoom(room, id, id);
  return room;
}

function drop(room: ServerRoom, playerId: string, at: number) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

afterEach(() => {
  __resetRoomStoreForTests();
  __setScaleFileReaderForTests();
});

describe('rules', () => {
  it('pays by distance on both sides of the target', () => {
    const expected = [
      [0, 4],
      [4, 4],
      [5, 3],
      [9, 3],
      [10, 2],
      [15, 2],
      [16, 1],
      [22, 1],
      [23, 0],
    ] as const;
    for (const [distance, points] of expected) {
      expect(pointsForGuess(50 + distance, 50)).toBe(points);
      expect(pointsForGuess(50 - distance, 50)).toBe(points);
    }
  });

  it('gives the clue giver the rounded average and sorts by distance', () => {
    const guesses = new Map([
      ['ben', 90],
      ['clara', 42],
      ['david', 40],
    ]);
    const result = scoreTurn(40, guesses, 'anna');
    expect(result.guesses.map((guess) => guess.playerId)).toEqual(['david', 'clara', 'ben']);
    expect(result.averagePoints).toBe(3);
    expect(result.pointsGained).toEqual({ anna: 3, ben: 0, clara: 4, david: 4 });
  });

  it('keeps the target away from both ends', () => {
    expect(pickTarget(0)).toBe(5);
    expect(pickTarget(0.999999)).toBe(95);
  });

  it('tidies clues and recognises numbers', () => {
    expect(normalizeClue('  warm\u200B \n tea ')).toBe('warm tea');
    for (const bad of ['', '   ', 'x'.repeat(41), 5, null, 'x'.repeat(1_000_000)])
      expect(normalizeClue(bad)).toBeNull();
    expect(['about 70', '７０', '½'].every(containsNumber)).toBe(true);
    expect(containsNumber('lukewarm tea')).toBe(false);
  });
});

describe('match flow', () => {
  it('lets everyone give one hint per pass and adds up a team score', () => {
    const room = makeRoom();
    updateSettings(room, 2, 'coop');
    startGame(room);
    expect(room.totalRounds).toBe(6);
    for (let round = 1; round <= 6; round += 1) {
      const giver = room.turnOrder[(round - 1) % 3]!;
      expect(room).toMatchObject({ phase: 'clue', currentRound: round });
      submitClue(room, giver, round, 'tea');
      const guessers = room.turnOrder.filter((id) => id !== giver);
      submitGuess(room, guessers[0]!, round, room.target);
      expect(settleRoom(room)).toBe('open');
      submitGuess(room, guessers[1]!, round, room.target);
      settleRoom(room);
      expect(room.phase).toBe('reveal');
      nextRound(room);
    }
    expect(room.phase).toBe('ended');
    expect(room.team).toEqual({ points: 24, max: 24 });
    expect(buildRoomView(room, 'anna')).toMatchObject({ clueGiverId: null, scale: null });
  });

  it('checks settings and player counts', () => {
    const room = makeRoom(['anna', 'ben']);
    for (const passes of [0, 1.5, 4])
      expect(() => updateSettings(room, passes, 'coop')).toThrow('between 1 and 3');
    expect(() => updateSettings(room, 1, '__proto__')).toThrow('Unknown game mode');
    updateSettings(room, 1, 'versus');
    expect(() => startGame(room)).toThrow('at least 3 connected players');
    updateSettings(room, 1, 'coop');
    startGame(room);
    expect(() => updateSettings(room, 1, 'coop')).toThrow('Cannot change settings');
  });

  it('accepts hints only from the clue giver and only valid ones', () => {
    const room = makeRoom();
    startGame(room);
    expect(() => submitClue(room, 'ben', 1, 'tea')).toThrow('not your turn');
    expect(() => submitClue(room, 'anna', 2, 'tea')).toThrow('already moved on');
    expect(() => submitClue(room, 'anna', 1, ' ')).toThrow('valid hint');
    expect(() => submitClue(room, 'anna', 1, 'around 70')).toThrow('Numbers are not allowed');
    submitClue(room, 'anna', 1, 'tea');
    expect(() => submitClue(room, 'anna', 1, 'coffee')).toThrow('Cannot give a hint');
  });

  it('allows one swap per turn', () => {
    const room = makeRoom();
    startGame(room);
    const first = room.scale!.id;
    expect(() => swapScale(room, 'ben', 1)).toThrow('not your turn');
    swapScale(room, 'anna', 1);
    expect(room.scale!.id).not.toBe(first);
    expect(() => swapScale(room, 'anna', 1)).toThrow('only once');
  });

  it('accepts one valid guess per player and none from the clue giver', () => {
    const room = makeRoom();
    startGame(room);
    submitClue(room, 'anna', 1, 'tea');
    expect(() => submitGuess(room, 'anna', 1, 50)).toThrow('you do not guess');
    for (const value of [-1, 101, 50.5])
      expect(() => submitGuess(room, 'ben', 1, value)).toThrow('Invalid position');
    submitGuess(room, 'ben', 1, 100);
    expect(() => submitGuess(room, 'ben', 1, 50)).toThrow('already submitted');
  });
});

describe('waiting', () => {
  it('skips the turn of an absent clue giver, several in a row if needed', () => {
    const room = makeRoom();
    startGame(room);
    const now = 1_000_000;
    drop(room, 'anna', now);
    expect(getStepState(room, now)).toBe('grace');
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS - 1);
    expect(room.currentRound).toBe(1);
    drop(room, 'ben', now);
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS);
    expect(room).toMatchObject({ phase: 'clue', currentRound: 3 });
    expect(room.team.max).toBe(0);
  });

  it('ends the match when only absent clue givers are left', () => {
    const room = makeRoom();
    startGame(room);
    drop(room, 'ben', 0);
    drop(room, 'clara', 0);
    skipWaiting(room, 'clue', 1);
    settleRoom(room);
    expect(room.phase).toBe('ended');
  });

  it('pauses while nobody is connected', () => {
    const room = makeRoom();
    startGame(room);
    for (const player of room.players) drop(room, player.id, 0);
    expect(settleRoom(room)).toBe('open');
    expect(room.currentRound).toBe(1);
  });

  it('reveals without points when all guessers are gone', () => {
    const room = makeRoom();
    startGame(room);
    submitClue(room, 'anna', 1, 'tea');
    drop(room, 'ben', 0);
    drop(room, 'clara', 0);
    settleRoom(room);
    expect(room).toMatchObject({ phase: 'reveal', team: { points: 0, max: 0 } });
  });

  it('lets the host skip an idle clue giver or missing guesses, once per step', () => {
    const room = makeRoom();
    startGame(room);
    skipWaiting(room, 'clue', 1);
    expect(room).toMatchObject({ phase: 'clue', currentRound: 2 });
    expect(() => skipWaiting(room, 'clue', 1)).toThrow('already moved on');
    submitClue(room, 'ben', 2, 'tea');
    expect(() => skipWaiting(room, 'guessing', 2)).toThrow('At least 1 player');
    submitGuess(room, 'anna', 2, 50);
    skipWaiting(room, 'guessing', 2);
    expect(room.phase).toBe('reveal');
  });
});

it('shows the target only to the clue giver and guesses only to their owner', () => {
  const room = makeRoom();
  startGame(room);
  expect(buildRoomView(room, 'anna').me).toMatchObject({
    target: room.target,
    canSwapScale: true,
  });
  expect(buildRoomView(room, 'ben').me).toEqual({ target: null, canSwapScale: false, guess: null });
  submitClue(room, 'anna', 1, 'tea');
  submitGuess(room, 'ben', 1, 77);
  const view = buildRoomView(room, 'clara');
  expect(view).toMatchObject({ clue: 'tea', result: null, me: { target: null, guess: null } });
  expect(JSON.stringify(view)).not.toMatch(/77|resumeToken/);
  expect(buildRoomView(room, 'ben').me.guess).toBe(77);
});

describe('scale library', () => {
  it('bundles the same number of unique scales in both languages', () => {
    const [en, de] = [getScaleLibrary('en'), getScaleLibrary('de')];
    expect(en).toHaveLength(110);
    expect(en.map((scale) => scale.id)).toEqual(de.map((scale) => scale.id));
    for (const library of [en, de])
      expect(new Set(library.map(({ left, right }) => `${left}|${right}`)).size).toBe(110);
  });

  it('skips invalid lines and starts over once all scales were seen', () => {
    __setScaleFileReaderForTests(() => '# note\nA,B\nonly one\nA,B,C\n,B\nC,D\n');
    expect(getScaleLibrary('en').map((scale) => scale.left)).toEqual(['A', 'C']);
    const seen = new Set<string>();
    expect(drawScale('en', seen).id).not.toBe(drawScale('en', seen).id);
    drawScale('en', seen);
    expect(seen.size).toBe(1);
  });
});
