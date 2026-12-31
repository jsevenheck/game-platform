import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { buildRoomView } from '../server/src/managers/broadcastManager';
import {
  getStepState,
  nextRound,
  settleRoom,
  skipWaiting,
  startGame,
  submitBluff,
  submitVote,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import type { ServerRoom } from '../core/src/types';

function makeRoom(playerIds = ['anna', 'ben', 'clara']): ServerRoom {
  const [host, ...guests] = playerIds;
  const room = createRoom(host!, { matchKey: 'match', hostPlayerId: host!, totalRounds: 2 });
  for (const id of guests) attachPlayerToRoom(room, id, id);
  return room;
}

function drop(room: ServerRoom, playerId: string, at: number) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

const optionBy = (room: ServerRoom, playerId: string) =>
  room.options.find((option) => option.authorIds.includes(playerId))!.id;
const truth = (room: ServerRoom) => room.options.find((option) => option.isTruth)!.id;

function writeBluffs(room: ServerRoom) {
  for (const player of room.players) submitBluff(room, player.id, `Zz bluff ${player.id}`);
  settleRoom(room);
}

afterEach(__resetRoomStoreForTests);

describe('match flow', () => {
  it('plays writing, voting, reveal and the end with accumulated points', () => {
    const room = makeRoom();
    startGame(room);
    for (const round of [1, 2]) {
      expect(room).toMatchObject({ phase: 'writing', currentRound: round });
      writeBluffs(room);
      expect(room.phase).toBe('voting');
      submitVote(room, 'anna', truth(room));
      submitVote(room, 'ben', optionBy(room, 'anna'));
      expect(settleRoom(room)).toBe('open');
      submitVote(room, 'clara', optionBy(room, 'anna'));
      settleRoom(room);
      expect(room.phase).toBe('reveal');
      expect(room.scores.get('anna')).toBe(4 * round);
      nextRound(room);
    }
    expect(room.phase).toBe('ended');
  });

  it('needs three connected players and validates the round count', () => {
    const room = makeRoom();
    for (const rounds of [0, 2.5, 16]) {
      expect(() => updateSettings(room, rounds)).toThrow('between 1 and 15');
    }
    drop(room, 'ben', Date.now());
    expect(() => startGame(room)).toThrow('Need at least 3 connected players to start');
  });

  it('accepts one bluff and one vote per player, never for the own bluff', () => {
    const room = makeRoom();
    startGame(room);
    expect(() => submitBluff(room, 'anna', '...')).toThrow('Please enter a valid bluff');
    submitBluff(room, 'anna', 'Zz first');
    expect(() => submitBluff(room, 'anna', 'Zz second')).toThrow('Bluff already submitted');
    submitBluff(room, 'ben', 'Zz ben');
    submitBluff(room, 'clara', 'Zz clara');
    settleRoom(room);
    expect(() => submitVote(room, 'anna', optionBy(room, 'anna'))).toThrow('your own bluff');
    expect(() => submitVote(room, 'anna', '0-0')).toThrow('Unknown answer option');
    submitVote(room, 'anna', truth(room));
    expect(() => submitVote(room, 'anna', truth(room))).toThrow('Vote already submitted');
  });
});

describe('writing the real answer', () => {
  it('pays three points, skips the vote and is not refused', () => {
    const room = makeRoom();
    startGame(room);
    submitBluff(room, 'anna', room.question!.answer);
    submitBluff(room, 'ben', 'Zz ben');
    submitBluff(room, 'clara', 'Zz clara');
    settleRoom(room);
    expect(room.options).toHaveLength(3);
    expect(() => submitVote(room, 'anna', truth(room))).toThrow('already know');
    submitVote(room, 'ben', truth(room));
    submitVote(room, 'clara', truth(room));
    settleRoom(room);
    expect(room.scores.get('anna')).toBe(3);
  });

  it('goes straight to the reveal when everyone knew it', () => {
    const room = makeRoom();
    startGame(room);
    for (const player of room.players) submitBluff(room, player.id, room.question!.answer);
    settleRoom(room);
    expect(room.phase).toBe('reveal');
    expect([...room.scores.values()]).toEqual([3, 3, 3]);
  });
});

describe('absent players', () => {
  it('waits the grace period for a dropped player, then moves on', () => {
    const room = makeRoom();
    startGame(room);
    submitBluff(room, 'anna', 'Zz anna');
    submitBluff(room, 'ben', 'Zz ben');
    const now = 1_000_000;
    drop(room, 'clara', now);
    expect(getStepState(room, now)).toBe('grace');
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS - 1);
    expect(room.phase).toBe('writing');
    settleRoom(room, now + ABSENT_PLAYER_GRACE_MS);
    expect(room.phase).toBe('voting');
  });

  it('pauses while nobody is connected', () => {
    const room = makeRoom();
    startGame(room);
    for (const player of room.players) drop(room, player.id, 0);
    expect(getStepState(room)).toBe('open');
  });

  it('lets the host move on without a player who is connected but idle', () => {
    const room = makeRoom();
    startGame(room);
    submitBluff(room, 'anna', 'Zz anna');
    expect(() => skipWaiting(room, 'writing', 1)).toThrow('At least 2 players');
    submitBluff(room, 'ben', 'Zz ben');
    skipWaiting(room, 'writing', 1);
    expect(room.phase).toBe('voting');
    // A second tap that still refers to the writing phase must not end the vote.
    expect(() => skipWaiting(room, 'writing', 1)).toThrow('already moved on');
    submitVote(room, 'clara', truth(room));
    skipWaiting(room, 'voting', 1);
    expect(room.scores.get('clara')).toBe(2);
  });
});

describe('views', () => {
  it('never exposes the real answer, authors or votes before the reveal', () => {
    const room = makeRoom();
    startGame(room);
    room.question = { id: 'q', text: 'Q?', answer: 'SECRETTRUTH', aliases: ['SECRETALIAS'] };
    submitBluff(room, 'ben', 'Zz ben secret');
    submitBluff(room, 'clara', 'Zz clara secret');
    const writing = JSON.stringify(buildRoomView(room, 'anna'));
    expect(writing).not.toMatch(/SECRET|secret/);
    expect(buildRoomView(room, 'ben').me.bluff).toBe('Zz ben secret');

    submitBluff(room, 'anna', 'Zz anna secret');
    settleRoom(room);
    submitVote(room, 'ben', truth(room));
    const voting = buildRoomView(room, 'anna');
    expect(voting.options).toHaveLength(4);
    for (const option of voting.options) expect(Object.keys(option).sort()).toEqual(['id', 'text']);
    expect(voting.result).toBeNull();
    expect(voting.me).toMatchObject({ ownOptionId: optionBy(room, 'anna'), votedOptionId: null });
    expect(JSON.stringify(voting)).not.toMatch(/SECRETALIAS|resumeToken|isTruth/);
  });
});

describe('number mode', () => {
  function startNumbers() {
    const room = makeRoom();
    updateSettings(room, 2, 'numbers');
    startGame(room);
    room.question = { id: 'n-x', text: 'How many?', answer: '1,500', aliases: [] };
    return room;
  }

  it('lists the numbers by size in one notation', () => {
    const room = startNumbers();
    submitBluff(room, 'anna', '12000');
    submitBluff(room, 'ben', ' 1.499 ');
    submitBluff(room, 'clara', '007');
    settleRoom(room);
    expect(buildRoomView(room, 'anna')).toMatchObject({ mode: 'numbers', phase: 'voting' });
    expect(room.options.map(({ text }) => text)).toEqual(['7', '1,499', '1,500', '12,000']);
  });

  it('merges equal numbers and recognises the real one in any notation', () => {
    const room = startNumbers();
    submitBluff(room, 'anna', '1.500');
    submitBluff(room, 'ben', '2 000');
    submitBluff(room, 'clara', '2000');
    settleRoom(room);
    expect([...room.knewAnswerIds]).toEqual(['anna']);
    expect(room.options.map(({ authorIds }) => authorIds)).toEqual([[], ['ben', 'clara']]);
  });

  it.each(['', 'many', '-5', '3,5', '1.23.456', '1e5', '1,500.000', '1234567890123', 5, null])(
    'rejects %s',
    (bluff) => {
      const room = startNumbers();
      expect(() => submitBluff(room, 'anna', bluff)).toThrow('Please enter a whole number');
      expect(room.bluffs.size).toBe(0);
    }
  );
});
