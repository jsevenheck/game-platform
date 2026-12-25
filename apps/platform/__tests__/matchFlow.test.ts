import { clearAllParties } from '../server/party/partyStore';
import { registerBlackout } from '../../../games/blackout/server/src/socketHandlers';
import { getRoom as getBlackoutRoom } from '../../../games/blackout/server/src/models/room';
import { registerFlip7 } from '../../../games/flip7/server/src/socketHandlers';
import { getRoom as getFlip7Room } from '../../../games/flip7/server/src/models/room';
import { registerGame as registerImposter } from '../../../games/imposter/server/src/handlers/socketHandlers';
import { getRoom as getImposterRoom } from '../../../games/imposter/server/src/models/room';
import { registerScout } from '../../../games/scout/server/src/socketHandlers';
import { getRoom as getScoutRoom } from '../../../games/scout/server/src/models/room';
import { registerGame as registerSecretSignals } from '../../../games/secret-signals/server/src/handlers/socketHandlers';
import { getRoom as getSecretSignalsRoom } from '../../../games/secret-signals/server/src/models/room';
import { startMatch, type Register } from './helpers/gameMatch';

/**
 * Whole matches through the real socket handlers, from the lobby to the result
 * and back, for the games whose handlers have no such test of their own.
 */

/** Fixed random numbers, so a failing match can be replayed. */
function seedRandom(seed: number) {
  let state = seed;
  vi.spyOn(Math, 'random').mockImplementation(() => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  clearAllParties();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** The latest state a player received. */
function lastView(match: ReturnType<typeof startMatch>, playerId: string) {
  return match.emissions
    .filter(
      ({ target, event }) =>
        target === match.bound[playerId].id && /^room(State|Update)$/.test(event)
    )
    .at(-1)!.payload;
}

describe('flip7', () => {
  it.each([1, 2, 3, 4, 5])('plays to the target score with shuffle %i', (seed) => {
    seedRandom(seed);
    const match = startMatch('flip7', registerFlip7 as Register, ['a', 'b', 'c']);
    const room = getFlip7Room(match.roomCode)!;
    match.act('a', 'setTargetScore', { targetScore: 100 });
    expect(match.act('a', 'startGame')).toEqual({ ok: true });

    for (let step = 0; step < 2_000 && room.phase !== 'ended'; step += 1) {
      vi.advanceTimersByTime(1_000);
      if (room.phase !== 'playing') continue;
      const round = room.currentRound!;
      if (round.pendingAction) {
        const { drawerId, eligibleTargets } = round.pendingAction;
        match.act(drawerId, 'chooseActionTarget', { targetPlayerId: eligibleTargets[0] });
        continue;
      }
      const current = round.turnOrder[round.currentTurnIndex]!;
      const other = round.turnOrder.find((playerId) => playerId !== current)!;
      const before = JSON.stringify(round);
      match.act(other, 'hit');
      match.act(other, 'stay');
      expect(JSON.stringify(round)).toBe(before); // only the player whose turn it is

      const { numberCards, flipThreeRemaining } = round.players[current]!;
      match.act(current, flipThreeRemaining > 0 || numberCards.length < 4 ? 'hit' : 'stay');
    }

    expect(room.phase).toBe('ended');
    expect(room.winnerIds).toHaveLength(1);
    const scores = Object.values(room.players).map((player) => player.totalScore);
    const winner = room.players[room.winnerIds[0]!]!;
    expect(winner.totalScore).toBe(Math.max(...scores));
    expect(winner.totalScore).toBeGreaterThanOrEqual(100);
    for (const player of Object.values(room.players)) {
      const total = room.roundHistory.reduce((sum, entry) => sum + entry.scores[player.id]!, 0);
      expect(player.totalScore).toBe(total);
    }

    match.act('b', 'playAgain');
    expect(room.phase).toBe('ended');
    match.act('a', 'playAgain');
    expect(room.phase).toBe('lobby');
    expect(Object.values(room.players).every((player) => player.totalScore === 0)).toBe(true);
  });
});

describe('scout', () => {
  it.each([1, 2, 3])('plays every round with shuffle %i', (seed) => {
    seedRandom(seed);
    const players = ['a', 'b', 'c'];
    const match = startMatch('scout', registerScout as Register, players);
    const room = getScoutRoom(match.roomCode)!;
    expect(match.act('a', 'startGame')).toEqual({ ok: true });

    for (let step = 0; step < 2_000 && room.phase !== 'ended'; step += 1) {
      vi.advanceTimersByTime(1_000);
      const waiting = players.find((playerId) => !room.players[playerId]!.setupConfirmed);
      if (waiting) {
        expect(match.act(waiting, 'flipRow', { flip: step % 2 === 0 })).toEqual({ ok: true });
        continue;
      }
      // Nobody ever sees the cards of another player.
      for (const playerId of players) {
        for (const player of lastView(match, playerId).players) {
          expect(player.row === null).toBe(player.id !== playerId);
        }
      }

      const trick = room.trick!;
      const current = trick.turnOrder[trick.currentTurnIndex]!;
      const other = players.find((playerId) => playerId !== current)!;
      expect(match.act(other, 'playCards', { startIndex: 0, count: 1 })).toMatchObject({
        ok: false,
      });

      const { row } = room.players[current]!;
      let played = false;
      for (let count = Math.min(3, row.length); count > 0 && !played; count -= 1) {
        for (let startIndex = 0; startIndex + count <= row.length && !played; startIndex += 1) {
          vi.advanceTimersByTime(1_000);
          played = match.act(current, 'playCards', { startIndex, count }).ok;
        }
      }
      if (!played) {
        const cardId = trick.currentPlay!.cards[0]!.id;
        expect(match.act(current, 'pass', { cardId, insertIndex: 0 })).toEqual({ ok: true });
      }
    }

    expect(room.phase).toBe('ended');
    expect(room.roundHistory).toHaveLength(players.length);
    const best = Math.max(...Object.values(room.players).map((player) => player.score));
    expect(room.winnerIds.length).toBeGreaterThan(0);
    for (const winnerId of room.winnerIds) expect(room.players[winnerId]!.score).toBe(best);

    expect(match.act('b', 'playAgain')).toMatchObject({ ok: false });
    expect(match.act('a', 'playAgain')).toEqual({ ok: true });
    expect(room.phase).toBe('lobby');
  });
});

describe('imposter', () => {
  function playToReveal(match: ReturnType<typeof startMatch>) {
    const room = getImposterRoom(match.roomCode)!;
    const infiltrator = room.infiltratorIds[0]!;
    const civilians = Object.keys(room.players).filter((playerId) => playerId !== infiltrator);
    // Words are drawn at random and may repeat, so past rounds may show this word too.
    const sees = (playerId: string) => {
      const { roundHistory: _past, ...view } = lastView(match, playerId);
      return JSON.stringify(view).includes(JSON.stringify(room.secretWord));
    };
    while (room.phase === 'description') {
      match.act(room.currentDescriberId!, 'submitDescription', { description: 'clue' });
    }
    vi.advanceTimersByTime(room.discussionDurationMs + 1);
    expect(civilians.every(sees)).toBe(true);
    expect(sees(infiltrator)).toBe(false);
    for (const playerId of civilians) match.act(playerId, 'submitVote', { targetId: infiltrator });
    match.act(infiltrator, 'submitVote', { targetId: civilians[0] });
    expect(room.phase).toBe('reveal');
    expect(room.waitingForGuess).toBe(true);
    expect(sees(infiltrator)).toBe(false); // still has to guess the word
    return { room, infiltrator, civilians, word: room.secretWord! };
  }

  it('scores a right, a wrong and a skipped guess and goes back to the lobby', () => {
    seedRandom(1);
    const match = startMatch('imposter', registerImposter as Register, ['a', 'b', 'c', 'd']);
    match.act('a', 'startGame');
    const expected: Record<string, number> = { a: 0, b: 0, c: 0, d: 0 };

    const first = playToReveal(match);
    expect(match.act(first.civilians[0]!, 'guessWord', { guess: first.word })).toMatchObject({
      ok: false,
    });
    expect(match.act(first.infiltrator, 'guessWord', { guess: first.word })).toEqual({ ok: true });
    expected[first.infiltrator]! += 2;

    expect(match.act('b', 'nextRound')).toMatchObject({ ok: false });
    expect(match.act('a', 'nextRound')).toEqual({ ok: true });
    const second = playToReveal(match);
    expect(match.act(second.infiltrator, 'guessWord', { guess: 'wrong word' })).toEqual({
      ok: true,
    });
    for (const playerId of second.civilians) expected[playerId]! += 1;

    match.act('a', 'nextRound');
    const third = playToReveal(match);
    expect(match.act('b', 'skipGuess')).toMatchObject({ ok: false });
    expect(match.act('a', 'skipGuess')).toEqual({ ok: true });
    for (const playerId of third.civilians) expected[playerId]! += 1;

    const { room } = third;
    const scores = Object.values(room.players).map((player) => [player.id, player.score]);
    expect(Object.fromEntries(scores)).toEqual(expected);

    expect(match.act('b', 'endGame')).toMatchObject({ ok: false });
    expect(match.act('a', 'endGame')).toEqual({ ok: true });
    expect(room.phase).toBe('ended');
    expect(match.act('b', 'restartGame')).toMatchObject({ ok: false });
    expect(match.act('a', 'restartGame')).toEqual({ ok: true });
    expect(room.phase).toBe('lobby');
    expect(Object.values(room.players).every((player) => player.score === 0)).toBe(true);
  });
});

describe('secret signals', () => {
  it('hides the card owners from agents until a team has found all its cards', () => {
    seedRandom(1);
    const match = startMatch('secret-signals', registerSecretSignals as Register, [
      'a',
      'b',
      'c',
      'd',
    ]);
    const room = getSecretSignalsRoom(match.roomCode)!;
    const seats = [
      ['a', 'red', 'director'],
      ['b', 'red', 'agent'],
      ['c', 'blue', 'director'],
      ['d', 'blue', 'agent'],
    ] as const;
    for (const [playerId, team, role] of seats) {
      match.act(playerId, 'assignTeam', { team });
      match.act(playerId, 'assignRole', { role });
    }
    expect(match.act('a', 'startGame')).toEqual({ ok: true });

    const team = room.currentTurnTeam!;
    const [director, agent] = team === 'red' ? ['a', 'b'] : ['c', 'd'];
    const [otherDirector, otherAgent] = team === 'red' ? ['c', 'd'] : ['a', 'b'];
    const signal = { word: 'Signal', number: 0 }; // 0: as many guesses as they like
    for (const playerId of [agent!, otherDirector!]) {
      expect(match.act(playerId, 'giveSignal', signal)).toMatchObject({ ok: false });
    }
    expect(match.act(director!, 'giveSignal', signal)).toEqual({ ok: true });

    const own = room.board.flatMap((card, index) => (card.type === team ? [index] : []));
    expect(match.act(director!, 'revealCard', { cardIndex: own[0] })).toMatchObject({ ok: false });
    expect(match.act(otherAgent!, 'revealCard', { cardIndex: own[0] })).toMatchObject({
      ok: false,
    });
    expect(match.act(agent!, 'focusCard', { cardIndex: own[0] })).toEqual({ ok: true });
    expect(match.act(director!, 'focusCard', { cardIndex: own[0] })).toMatchObject({ ok: false });

    for (const cardIndex of own) {
      expect(room.phase).toBe('playing');
      for (const playerId of [agent!, otherAgent!]) {
        const hidden = lastView(match, playerId).board.filter((card: any) => !card.revealed);
        expect(hidden.every((card: any) => card.type === null)).toBe(true);
      }
      vi.advanceTimersByTime(1_000);
      expect(match.act(agent!, 'revealCard', { cardIndex })).toEqual({ ok: true });
    }

    expect(room.phase).toBe('ended');
    expect(room.winningTeams).toEqual([team]);
    expect(match.act('b', 'restartGame')).toMatchObject({ ok: false });
    expect(match.act('a', 'restartGame')).toEqual({ ok: true });
    expect(room.phase).toBe('lobby');
  });
});

describe('blackout', () => {
  it('moves the reader role to each winner and ends after the last round', () => {
    const players = ['a', 'b', 'c'];
    const match = startMatch('blackout', registerBlackout as Register, players);
    const room = getBlackoutRoom(match.roomCode)!;
    for (let i = 0; i < 10; i += 1) match.act('a', 'updateMaxRounds', { delta: -1 });
    expect(room.maxRounds).toBe(5);
    match.act('a', 'updateRoomSettings', { language: 'en', excludedLetters: ['q', '7', 'q'] });
    expect(room).toMatchObject({ language: 'en', excludedLetters: ['Q'] });
    expect(match.act('a', 'startGame')).toEqual({ ok: true });

    const points: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let round = 0; round < 5; round += 1) {
      const reader = room.hostId!;
      const [winner, loser] = players.filter((playerId) => playerId !== reader);
      match.act(reader, 'selectWinner', { winnerId: winner }); // not revealed yet
      expect(room.phase).toBe('playing');
      match.act(reader, 'revealCategory');
      match.act(reader, 'rerollPrompt');
      expect(room.currentRound!.revealed).toBe(false);
      match.act(reader, 'revealCategory');
      match.act(loser!, 'selectWinner', { winnerId: loser });
      match.act(reader, 'selectWinner', { winnerId: reader });
      expect(room.phase).toBe('playing');

      match.act(reader, 'selectWinner', { winnerId: winner });
      points[winner!]! += 1;
      expect(room.hostId).toBe(winner);
      vi.advanceTimersByTime(5_000);
    }

    expect(room.phase).toBe('ended');
    const scores = Object.values(room.players).map((player) => [player.id, player.score]);
    expect(Object.fromEntries(scores)).toEqual(points);

    const host = room.hostId!;
    match.act(
      players.find((playerId) => playerId !== host)!,
      'restartGame'
    );
    expect(room.phase).toBe('ended');
    match.act(host, 'restartGame');
    expect(room.phase).toBe('lobby');
    expect(Object.values(room.players).every((player) => player.score === 0)).toBe(true);
  });
});
