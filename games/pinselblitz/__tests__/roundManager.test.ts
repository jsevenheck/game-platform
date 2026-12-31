import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import {
  CHOOSE_SECONDS,
  MAX_WORD_LENGTH,
  MIN_RESUME_MS,
  REVEAL_SECONDS,
} from '../core/src/constants';
import type { ServerRoom } from '../core/src/types';
import { buildRoomView } from '../server/src/managers/broadcastManager';
import {
  chooseWord,
  draw,
  nextTurn,
  resumeClock,
  settleRoom,
  skipTurn,
  startGame,
  submitGuess,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import {
  __setWordFileReaderForTests,
  drawChoices,
  getWordLibrary,
} from '../server/src/utils/wordLibrary';

const T0 = 1_000_000;

function makeRoom(playerIds = ['anna', 'ben', 'clara']): ServerRoom {
  const [host, ...guests] = playerIds;
  const room = createRoom(host!, { matchKey: 'match', hostPlayerId: host! });
  for (const id of guests) attachPlayerToRoom(room, id, id);
  return room;
}
/** Anna draws the word "Elephant"; 80 seconds. */
function drawing(playerIds?: string[]): ServerRoom {
  const room = makeRoom(playerIds);
  startGame(room, T0);
  room.choices[0] = { id: 'w-x', text: 'Elephant', aliases: [] };
  chooseWord(room, 'anna', 1, 0, T0);
  return room;
}
function drop(room: ServerRoom, playerId: string, at = T0) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

afterEach(() => {
  __resetRoomStoreForTests();
  __setWordFileReaderForTests();
});

describe('lobby', () => {
  it('checks settings and the number of players', () => {
    const room = makeRoom(['anna', 'ben']);
    expect(() => startGame(room)).toThrow('Need at least 3 connected players to start');
    for (const [passes, seconds] of [
      [0, 80],
      [4, 80],
      [1.5, 80],
      [1, 39],
      [1, 121],
    ] as const)
      expect(() => updateSettings(room, passes, seconds)).toThrow('must be');
    updateSettings(room, 3, 40);
    attachPlayerToRoom(room, 'clara', 'clara');
    startGame(room);
    expect(room).toMatchObject({ phase: 'choosing', totalTurns: 9, drawerId: 'anna' });
    expect(() => updateSettings(room, 1, 80)).toThrow('Cannot change settings in phase choosing');
  });
});

describe('a turn', () => {
  it('lets only the drawer choose and draw', () => {
    const room = makeRoom();
    startGame(room, T0);
    expect(() => chooseWord(room, 'ben', 1, 0)).toThrow('It is not your turn');
    expect(() => chooseWord(room, 'anna', 1, 3)).toThrow('Unknown word');
    expect(() => chooseWord(room, 'anna', 2, 0)).toThrow('already moved on');
    chooseWord(room, 'anna', 1, 1, T0);
    expect(room).toMatchObject({ phase: 'drawing', deadline: T0 + 80_000 });
    const op = { type: 'start', color: 1, brush: 1, points: [5, 5] };
    expect(() => draw(room, 'ben', 1, op)).toThrow('It is not your turn');
    expect(() => draw(room, 'anna', 1, { type: 'boom' })).toThrow('not a valid drawing step');
    expect(() => draw(room, 'anna', 1, { type: 'undo' })).toThrow('not possible');
    expect(draw(room, 'anna', 1, op)).toEqual(op);
    expect(room.board.strokes).toHaveLength(1);
  });

  it('picks a word when the drawer takes too long', () => {
    const room = makeRoom();
    startGame(room, T0);
    expect(settleRoom(room, T0)).toBe(CHOOSE_SECONDS * 1000);
    settleRoom(room, T0 + CHOOSE_SECONDS * 1000);
    expect(room.phase).toBe('drawing');
    expect(room.word).not.toBeNull();
  });

  it('scores fast guesses higher and ends when everyone has solved it', () => {
    const room = drawing();
    expect(() => submitGuess(room, 'anna', 1, 'Elephant', T0)).toThrow('your own drawing');
    expect(() => submitGuess(room, 'ben', 1, ' ', T0)).toThrow('Please enter a guess');
    expect(submitGuess(room, 'ben', 1, 'Mouse', T0)).toBe('wrong');
    expect(submitGuess(room, 'ben', 1, 'the elephant', T0)).toBe('correct');
    expect(() => submitGuess(room, 'ben', 1, 'elephant', T0)).toThrow('already guessed');
    settleRoom(room, T0);
    expect(room.phase).toBe('drawing');
    submitGuess(room, 'clara', 1, 'elephant', T0 + 40_000);
    expect(settleRoom(room, T0 + 40_000)).toBe(REVEAL_SECONDS * 1000);
    expect(room).toMatchObject({ phase: 'reveal', endReason: 'solved' });
    expect(room.players.map((player) => player.points)).toEqual([85, 100, 70]);
    nextTurn(room, 1, T0 + 50_000);
    expect(room).toMatchObject({ phase: 'choosing', currentTurn: 2, drawerId: 'ben', word: null });
    expect(room.players.map((player) => player.turnPoints)).toEqual([0, 0, 0]);
    expect(() => nextTurn(room, 1)).toThrow('already moved on');
  });

  it('ends on time and refuses late guesses', () => {
    const room = drawing();
    submitGuess(room, 'ben', 1, 'elephant', T0);
    expect(() => submitGuess(room, 'clara', 1, 'elephant', T0 + 80_000)).toThrow('moved on');
    settleRoom(room, T0 + 80_000);
    expect(room).toMatchObject({ phase: 'reveal', endReason: 'time' });
    expect(findPlayer(room, 'anna')!.points).toBe(50);
  });

  it('can be skipped, and the game ends after the last one', () => {
    const room = makeRoom();
    updateSettings(room, 1, 80);
    startGame(room, T0);
    skipTurn(room, 1, T0);
    expect(room).toMatchObject({ phase: 'choosing', currentTurn: 2 });
    expect(() => skipTurn(room, 1, T0)).toThrow('already moved on');
    chooseWord(room, 'ben', 2, 0, T0);
    skipTurn(room, 2, T0);
    expect(room).toMatchObject({ phase: 'reveal', endReason: 'skipped' });
    settleRoom(room, T0 + REVEAL_SECONDS * 1000);
    skipTurn(room, 3, T0);
    expect(room).toMatchObject({ phase: 'ended', drawerId: null, deadline: null });
    expect(settleRoom(room, T0)).toBeNull();
  });
});

describe('what each player sees', () => {
  it('shows the choices to the drawer only', () => {
    const room = makeRoom();
    startGame(room, T0);
    expect(buildRoomView(room, 'anna', T0).me.choices).toHaveLength(3);
    expect(buildRoomView(room, 'ben', T0).me.choices).toEqual([]);
  });

  it('keeps the word and close guesses from those who still guess', () => {
    const room = drawing(['anna', 'ben', 'clara', 'david']);
    submitGuess(room, 'ben', 1, 'elephnt', T0);
    submitGuess(room, 'clara', 1, 'elephant', T0);
    const seenBy = (id: string) => buildRoomView(room, id, T0);
    expect(JSON.stringify(seenBy('david')).toLowerCase()).not.toContain('eleph');
    expect(seenBy('david').guesses).toEqual([
      { id: 2, playerId: 'clara', text: null, result: 'correct' },
    ]);
    expect(seenBy('ben').guesses).toHaveLength(2);
    expect(seenBy('ben').me.word).toBeNull();
    for (const id of ['anna', 'clara']) {
      expect(seenBy(id).me.word).toBe('Elephant');
      expect(seenBy(id).guesses).toHaveLength(2);
    }
  });

  it('reveals a letter at half time and another at three quarters', () => {
    const room = drawing();
    const letters = (at: number) =>
      buildRoomView(room, 'ben', T0 + at).mask.filter((char) => char !== null).length;
    expect(settleRoom(room, T0)).toBe(40_000);
    expect([39_999, 40_000, 59_999, 60_000].map(letters)).toEqual([0, 1, 1, 2]);
    expect(settleRoom(room, T0 + 40_000)).toBe(20_000);
  });
});

describe('dropped players', () => {
  it('waits for a drawer who reloads and moves on without one who stays away', () => {
    const room = makeRoom();
    startGame(room, T0);
    drop(room, 'anna');
    expect(settleRoom(room, T0)).toBe(ABSENT_PLAYER_GRACE_MS);
    expect(room.currentTurn).toBe(1);
    settleRoom(room, T0 + ABSENT_PLAYER_GRACE_MS);
    expect(room).toMatchObject({ phase: 'choosing', currentTurn: 2, drawerId: 'ben' });
  });

  it('ends the drawing when the drawer stays away and keeps the points', () => {
    const room = drawing();
    submitGuess(room, 'ben', 1, 'elephant', T0);
    drop(room, 'anna');
    settleRoom(room, T0 + ABSENT_PLAYER_GRACE_MS);
    expect(room).toMatchObject({ phase: 'reveal', endReason: 'left' });
    expect(room.players.map((player) => player.points)).toEqual([50, 100, 0]);
  });

  it('does not wait for an absent guesser or count them against the drawer', () => {
    const room = drawing();
    drop(room, 'clara');
    submitGuess(room, 'ben', 1, 'elephant', T0);
    expect(settleRoom(room, T0)).toBe(ABSENT_PLAYER_GRACE_MS);
    settleRoom(room, T0 + ABSENT_PLAYER_GRACE_MS);
    expect(room).toMatchObject({ phase: 'reveal', endReason: 'solved' });
    expect(findPlayer(room, 'anna')!.points).toBe(100);
  });

  it('pauses while nobody is there and leaves time after coming back', () => {
    const room = drawing();
    for (const { id } of room.players) drop(room, id);
    expect(settleRoom(room, T0 + 500_000)).toBeNull();
    expect(room.phase).toBe('drawing');
    resumeClock(room, T0 + 500_000);
    expect(room.deadline).toBe(T0 + 500_000 + MIN_RESUME_MS);
    // Letters that were visible before stay visible.
    const { mask } = buildRoomView(room, 'ben', T0 + 500_000);
    expect(mask.filter((char) => char !== null)).toHaveLength(2);
  });
});

describe('words', () => {
  it('ship in both languages with the same word on the same line', () => {
    const en = getWordLibrary('en');
    const de = getWordLibrary('de');
    expect(en.length).toBeGreaterThanOrEqual(300);
    expect(de.map((word) => word.id)).toEqual(en.map((word) => word.id));
  });

  it('skip invalid lines', () => {
    __setWordFileReaderForTests(
      () =>
        `# comment\n\nCat|Kitty\nDog\ncat\nab\n${'x'.repeat(MAX_WORD_LENGTH + 1)}\nCow|\nFish\nBird`
    );
    expect(getWordLibrary('en')).toEqual([
      { id: 'w-3', text: 'Cat', aliases: ['Kitty'] },
      { id: 'w-4', text: 'Dog', aliases: [] },
      { id: 'w-9', text: 'Fish', aliases: [] },
      { id: 'w-10', text: 'Bird', aliases: [] },
    ]);
  });

  it('fail early when a file has too few words', () => {
    __setWordFileReaderForTests(() => 'Cat\nDog');
    expect(() => getWordLibrary('en')).toThrow('Not enough valid words');
  });

  it('do not repeat until they run out', () => {
    __setWordFileReaderForTests(() => 'Cat\nDog\nCow\nFish\nBird\nHorse\nMouse');
    const seen = new Set<string>();
    const first = [...drawChoices('en', seen), ...drawChoices('en', seen)].map((word) => word.id);
    expect(new Set(first).size).toBe(6);
    expect(new Set(drawChoices('en', seen).map((word) => word.id)).size).toBe(3);
    expect(seen.size).toBe(3);
  });
});
