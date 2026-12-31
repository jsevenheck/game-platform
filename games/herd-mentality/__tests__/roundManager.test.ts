import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  __resetPromptLibraryCacheForTests,
  __setPromptFileReaderForTests,
} from '../server/src/utils/promptLibrary';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
} from '../server/src/models/room';
import {
  HerdMentalityError,
  nextRound,
  revealAnswers,
  skipWaiting,
  restartGame,
  startGame,
  submitAnswer,
  updateSettings,
} from '../server/src/managers/roundManager';
import { buildRoomView } from '../server/src/managers/broadcastManager';

beforeEach(() => {
  __resetRoomStoreForTests();
  __setPromptFileReaderForTests(() => 'prompt\n"Q1"\n"Q2"\n');
});
afterEach(() => {
  __resetPromptLibraryCacheForTests();
  __setPromptFileReaderForTests();
});

function roomWithFour() {
  const room = createRoom('Host', { matchKey: 'match-1', totalRounds: 2, hostPlayerId: 'host' });
  const ids = ['host'];
  for (const name of ['B', 'C', 'D'])
    ids.push(attachPlayerToRoom(room, name, name.toLowerCase()).playerId);
  startGame(room);
  return { room, ids };
}

describe('updateSettings', () => {
  function lobbyRoom() {
    return createRoom('Host', { matchKey: 'settings', totalRounds: 2, hostPlayerId: 'host' });
  }

  it('changes rounds and cow goal in the lobby', () => {
    const room = lobbyRoom();
    updateSettings(room, { totalRounds: 1, targetCows: 5 });
    expect(room.totalRounds).toBe(1);
    expect(room.targetCows).toBe(5);
    expect(room.baseTargetCows).toBe(5);
  });

  it('applies a partial change without touching the other value', () => {
    const room = lobbyRoom();
    updateSettings(room, { targetCows: 10 });
    expect(room.totalRounds).toBe(2);
    expect(room.targetCows).toBe(10);
  });

  it('rejects changes after the game has started', () => {
    const { room } = roomWithFour();
    expect(() => updateSettings(room, { targetCows: 5 })).toThrow(
      'Cannot change settings in phase answering'
    );
  });

  it.each([0, 3, 1.5, Number.NaN, -1])('rejects %s rounds', (rounds) => {
    const room = lobbyRoom();
    expect(() => updateSettings(room, { totalRounds: rounds })).toThrow(HerdMentalityError);
    expect(room.totalRounds).toBe(2);
  });

  it.each([2, 16, 4.5, Number.NaN])('rejects %s target cows', (cows) => {
    const room = lobbyRoom();
    expect(() => updateSettings(room, { targetCows: cows })).toThrow(HerdMentalityError);
    expect(room.baseTargetCows).toBe(8);
  });

  it('keeps the chosen goal on restart even after tie-break escalation', () => {
    const room = lobbyRoom();
    updateSettings(room, { targetCows: 4 });
    for (const name of ['B', 'C', 'D']) attachPlayerToRoom(room, name, name.toLowerCase());
    startGame(room);
    room.targetCows += 2;
    room.phase = 'ended';
    restartGame(room);
    expect(room.targetCows).toBe(4);
  });
});

describe('round lifecycle', () => {
  it('requires four connected players and starts with a prompt', () => {
    const room = createRoom('Host', { matchKey: 'few', totalRounds: 2 });
    expect(() => startGame(room)).toThrow('at least 4');
    const setup = roomWithFour();
    expect(setup.room.phase).toBe('answering');
    expect(['Q1', 'Q2']).toContain(setup.room.prompt?.text);
  });
  it('rejects duplicate submissions and reveals majority scoring privately until reveal', () => {
    const { room, ids } = roomWithFour();
    submitAnswer(room, ids[0]!, ' Pizza ');
    expect(room.phase).toBe('answering');
    expect(() => submitAnswer(room, ids[0]!, 'pizza')).toThrow('already submitted');
    submitAnswer(room, ids[1]!, 'pizza');
    submitAnswer(room, ids[2]!, 'pizza');
    submitAnswer(room, ids[3]!, 'pizza');
    expect(room.phase).toBe('allSubmitted');
    expect(buildRoomView(room).answers).toEqual([]);
    expect(buildRoomView(room).result).toBeNull();
    revealAnswers(room);
    expect(room.phase).toBe('reveal');
    expect(room.cows.get(ids[0]!)).toBe(1);
    expect(room.cows.get(ids[1]!)).toBe(1);
    expect(room.pinkCowPlayerId).toBeNull();
    expect(room.roundResult?.groups[0]?.count).toBe(4);
  });
  it('gives a sole unmatched answer the Pink Cow and advances to a fresh prompt', () => {
    const { room, ids } = roomWithFour();
    submitAnswer(room, ids[0]!, 'Pizza');
    submitAnswer(room, ids[1]!, 'pizza');
    submitAnswer(room, ids[2]!, 'Pizza');
    submitAnswer(room, ids[3]!, 'Salat');
    revealAnswers(room);
    expect(room.pinkCowPlayerId).toBe(ids[3]);
    nextRound(room);
    expect(room.currentRound).toBe(2);
    expect(room.answers.size).toBe(0);
    expect(room.phase).toBe('answering');
  });
  it('rejects answer and reveal actions in the wrong phase', () => {
    const { room, ids } = roomWithFour();
    expect(() => revealAnswers(room)).toThrow(HerdMentalityError);
    submitAnswer(room, ids[0]!, 'x');
    expect(room.phase).toBe('answering');
  });
  it('blocks a player with the Pink Cow from winning at the target', () => {
    const { room, ids } = roomWithFour();
    room.cows.set(ids[3]!, 8);
    submitAnswer(room, ids[0]!, 'Pizza');
    submitAnswer(room, ids[1]!, 'Pizza');
    submitAnswer(room, ids[2]!, 'Pizza');
    submitAnswer(room, ids[3]!, 'Salat');
    revealAnswers(room);
    expect(room.pinkCowPlayerId).toBe(ids[3]);
    expect(room.roundResult?.winnerIds).toEqual([]);
    expect(room.phase).toBe('reveal');
  });
  it('ends immediately when a non-pink player reaches eight cows', () => {
    const { room, ids } = roomWithFour();
    room.cows.set(ids[0]!, 7);
    submitAnswer(room, ids[0]!, 'Pizza');
    submitAnswer(room, ids[1]!, 'Pizza');
    submitAnswer(room, ids[2]!, 'Pizza');
    submitAnswer(room, ids[3]!, 'Salat');
    revealAnswers(room);
    expect(room.roundResult?.winnerIds).toEqual([ids[0]]);
    expect(room.phase).toBe('ended');
  });
  it('crowns the leaders without the Pink Cow when the questions run out', () => {
    const { room, ids } = roomWithFour();
    room.currentRound = room.totalRounds;
    room.cows.set(ids[0]!, 2);
    room.cows.set(ids[1]!, 2);
    room.cows.set(ids[3]!, 5);
    submitAnswer(room, ids[0]!, 'Pizza');
    submitAnswer(room, ids[1]!, 'Pizza');
    submitAnswer(room, ids[2]!, 'Pizza');
    submitAnswer(room, ids[3]!, 'Salat');
    revealAnswers(room);
    expect(room.pinkCowPlayerId).toBe(ids[3]);
    expect(room.phase).toBe('ended');
    expect(room.roundResult?.winnerIds).toEqual([ids[0], ids[1]]);
  });
  it('names no winner when the questions run out and nobody has a cow', () => {
    const { room, ids } = roomWithFour();
    room.currentRound = room.totalRounds;
    ['a', 'b', 'c', 'd'].forEach((answer, index) => submitAnswer(room, ids[index]!, answer));
    revealAnswers(room);
    expect(room.phase).toBe('ended');
    expect(room.roundResult?.winnerIds).toEqual([]);
  });
  it('does not award cows when the most common answers are tied', () => {
    const { room, ids } = roomWithFour();
    submitAnswer(room, ids[0]!, 'Pizza');
    submitAnswer(room, ids[1]!, 'Pizza');
    submitAnswer(room, ids[2]!, 'Salat');
    submitAnswer(room, ids[3]!, 'Salat');
    revealAnswers(room);

    expect(room.cows.get(ids[0]!)).toBe(0);
    expect(room.cows.get(ids[1]!)).toBe(0);
    expect(room.cows.get(ids[2]!)).toBe(0);
    expect(room.cows.get(ids[3]!)).toBe(0);
    expect(room.pinkCowPlayerId).toBeNull();
    expect(room.roundResult?.majorityAnswer).toBeNull();
  });
  it('raises the target when multiple players reach it in the same round', () => {
    const { room, ids } = roomWithFour();
    room.cows.set(ids[0]!, 7);
    room.cows.set(ids[1]!, 7);
    submitAnswer(room, ids[0]!, 'Pizza');
    submitAnswer(room, ids[1]!, 'Pizza');
    submitAnswer(room, ids[2]!, 'Pizza');
    submitAnswer(room, ids[3]!, 'Pizza');
    revealAnswers(room);

    expect(room.targetCows).toBe(9);
    expect(room.roundResult?.winnerIds).toEqual([]);
    expect(room.phase).toBe('reveal');
  });
});

describe('skipWaiting', () => {
  it('goes on with two answers; the missing players get no cow', () => {
    const { room, ids } = roomWithFour();
    submitAnswer(room, ids[0]!, 'Dog');
    expect(() => skipWaiting(room, 1)).toThrow('At least 2 players must have answered first');
    submitAnswer(room, ids[1]!, 'dog');
    expect(() => skipWaiting(room, 2)).toThrow('The game has already moved on');
    skipWaiting(room, 1);
    expect(room.phase).toBe('allSubmitted');
    revealAnswers(room);
    expect(ids.map((id) => room.cows.get(id))).toEqual([1, 1, 0, 0]);
    expect(() => skipWaiting(room, 1)).toThrow('The game has already moved on');
  });
});

it('does not repeat prompts in the next match of the same party', () => {
  const seenPromptIds = new Set<string>();
  const texts = ['one', 'two'].map((matchKey) => {
    const room = createRoom('Host', {
      matchKey,
      totalRounds: 1,
      hostPlayerId: 'host',
      seenPromptIds,
    });
    for (const name of ['B', 'C', 'D']) attachPlayerToRoom(room, name);
    startGame(room);
    return room.prompt!.text;
  });
  expect(texts.sort()).toEqual(['Q1', 'Q2']);
});
