import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { FORBIDDEN_WORDS } from '../core/src/constants';
import { countTurns } from '../core/src/rules';
import type { ServerRoom } from '../core/src/types';
import {
  correctCard,
  markCard,
  nextTurn,
  settleRoom,
  shuffleTeams,
  skipExplainer,
  startGame,
  startTurn,
  switchTeam,
  updateSettings,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import {
  __setCardFileReaderForTests,
  drawCard,
  getCardLibrary,
} from '../server/src/utils/cardLibrary';

const T0 = 1_000_000;

/** Joining in turn puts a1, a2, … into team a and b1, b2, … into team b. */
function makeRoom(playerIds = ['a1', 'b1', 'a2', 'b2']): ServerRoom {
  const [host, ...guests] = playerIds;
  const room = createRoom(host!, { matchKey: 'match', hostPlayerId: host! });
  for (const id of guests) attachPlayerToRoom(room, id, id);
  return room;
}

function explaining(playerIds?: string[]): ServerRoom {
  const room = makeRoom(playerIds);
  startGame(room);
  startTurn(room, 'a1', 1, T0);
  return room;
}

function drop(room: ServerRoom, playerId: string, at = T0) {
  Object.assign(findPlayer(room, playerId)!, { connected: false, disconnectedAt: at });
}

const teamOf = (room: ServerRoom, team: 'a' | 'b') =>
  room.players.filter((player) => player.team === team).map((player) => player.id);

afterEach(() => {
  __resetRoomStoreForTests();
  __setCardFileReaderForTests();
});

describe('lobby', () => {
  it('balances the teams on joining and lets players switch', () => {
    const room = makeRoom(['a1', 'b1', 'a2', 'b2', 'a3']);
    expect(teamOf(room, 'a')).toEqual(['a1', 'a2', 'a3']);
    switchTeam(room, 'a3', 'b');
    expect(teamOf(room, 'b')).toEqual(['b1', 'b2', 'a3']);
    expect(() => switchTeam(room, 'a3', 'c')).toThrow('Unknown team');
  });

  it('shuffles into two even teams and spreads offline players', () => {
    const room = makeRoom(['1', '2', '3', '4', '5', '6']);
    drop(room, '1');
    drop(room, '3');
    for (let i = 0; i < 20; i++) {
      shuffleTeams(room);
      for (const team of ['a', 'b'] as const) {
        const ids = teamOf(room, team);
        expect(ids).toHaveLength(3);
        expect(ids.filter((id) => findPlayer(room, id)!.connected)).toHaveLength(2);
      }
    }
  });

  it('checks settings and team sizes', () => {
    const room = makeRoom();
    for (const [rounds, seconds] of [
      [0, 60],
      [4, 60],
      [1.5, 60],
      [2, 29],
      [2, 121],
    ] as const) {
      expect(() => updateSettings(room, rounds, seconds)).toThrow();
    }
    switchTeam(room, 'a2', 'b');
    expect(() => startGame(room)).toThrow('Each team needs at least 2 connected players');
    switchTeam(room, 'a2', 'a');
    drop(room, 'b1');
    expect(() => startGame(room)).toThrow('Need at least 4 connected players to start');
  });
});

describe('turn order', () => {
  it('gives both teams equally many turns, even with different sizes', () => {
    expect(countTurns(2, 3, 2)).toBe(12);
    const room = makeRoom(['a1', 'b1', 'a2', 'b2', 'a3']);
    updateSettings(room, 1, 60);
    startGame(room);
    const explainers: string[] = [];
    while (room.phase !== 'ended') {
      explainers.push(room.explainerId!);
      startTurn(room, room.explainerId!, room.currentTurn, T0);
      settleRoom(room, T0 + 60_000);
      nextTurn(room);
    }
    expect(explainers).toEqual(['a1', 'b1', 'a2', 'b2', 'a3', 'b1']);
  });

  it('lets only the explainer start the clock, and only for the current turn', () => {
    const room = makeRoom();
    startGame(room);
    expect(() => startTurn(room, 'a2', 1)).toThrow('It is not your turn');
    expect(() => startTurn(room, 'a1', 2)).toThrow('already moved on');
  });
});

describe('cards', () => {
  it('scores correct, skipped and forbidden cards', () => {
    const room = explaining();
    for (const [player, outcome] of [
      ['a1', 'correct'],
      ['a1', 'correct'],
      ['a1', 'skipped'],
      ['b2', 'buzzed'],
    ] as const) {
      markCard(room, player, room.card!.id, outcome, T0 + 1);
    }
    expect(room.scores).toEqual({ a: 1, b: 0 });
    expect(new Set(room.turnCards.map((card) => card.id)).size).toBe(4);
  });

  it('allows negative scores', () => {
    const room = explaining();
    markCard(room, 'b1', room.card!.id, 'buzzed', T0 + 1);
    expect(room.scores.a).toBe(-1);
  });

  it('checks who may decide what', () => {
    const room = explaining();
    const { id } = room.card!;
    const forbidden = [
      ['a2', 'correct'],
      ['a2', 'buzzed'],
      ['a1', 'buzzed'],
      ['b1', 'correct'],
      ['b1', 'skipped'],
    ] as const;
    for (const [player, outcome] of forbidden) {
      expect(() => markCard(room, player, id, outcome, T0 + 1)).toThrow('You cannot decide');
    }
  });

  it('ignores taps for the previous card and after the time is up', () => {
    const room = explaining();
    const first = room.card!.id;
    markCard(room, 'a1', first, 'correct', T0 + 1);
    expect(() => markCard(room, 'b1', first, 'buzzed', T0 + 2)).toThrow('already moved on');
    expect(() => markCard(room, 'a1', room.card!.id, 'correct', T0 + 60_000)).toThrow(
      'already moved on'
    );
    expect(room.scores.a).toBe(1);
  });

  it('lets the host correct results after the turn, also the card in play', () => {
    const room = explaining();
    const first = room.card!.id;
    markCard(room, 'b1', first, 'buzzed', T0 + 1);
    expect(() => correctCard(room, first, 'correct')).toThrow('Cannot correct a card');
    expect(settleRoom(room, T0 + 60_000)).toBeNull();
    correctCard(room, first, 'correct');
    correctCard(room, room.turnCards[1]!.id, 'correct');
    correctCard(room, room.turnCards[1]!.id, 'correct');
    expect(room.scores.a).toBe(2);
    expect(() => correctCard(room, 'nope', 'correct')).toThrow('already moved on');
  });
});

describe('absent players', () => {
  it('waits for the explainer, then a teammate takes over', () => {
    const room = makeRoom();
    startGame(room);
    drop(room, 'a1');
    expect(settleRoom(room, T0 + 4_000)).toBe(ABSENT_PLAYER_GRACE_MS - 4_000);
    expect(settleRoom(room, T0 + ABSENT_PLAYER_GRACE_MS)).toBeNull();
    expect(room).toMatchObject({ explainerId: 'a2', currentTurn: 1 });
  });

  it('skips the turns of a team that is gone, but pauses when nobody is left', () => {
    const room = makeRoom();
    startGame(room);
    drop(room, 'a1');
    drop(room, 'a2');
    settleRoom(room, T0 + ABSENT_PLAYER_GRACE_MS);
    expect(room).toMatchObject({ explainerId: 'b1', currentTurn: 2, phase: 'ready' });
    drop(room, 'b1');
    drop(room, 'b2');
    expect(settleRoom(room, T0 + 10 * ABSENT_PLAYER_GRACE_MS)).toBeNull();
    expect(room.currentTurn).toBe(2);
  });

  it('lets the host replace the explainer once per tap', () => {
    const room = makeRoom();
    startGame(room);
    skipExplainer(room, 1, 'a1');
    expect(room.explainerId).toBe('a2');
    expect(() => skipExplainer(room, 1, 'a1')).toThrow('already moved on');
  });
});

describe('card library', () => {
  it('has plenty of valid cards in both languages', () => {
    for (const locale of ['en', 'de'] as const) {
      const cards = getCardLibrary(locale);
      expect(cards.length).toBeGreaterThanOrEqual(150);
      for (const card of cards) {
        expect(card.forbidden).toHaveLength(FORBIDDEN_WORDS);
        // A forbidden word inside the word itself would be a wasted slot.
        for (const word of card.forbidden)
          expect(card.word.toLowerCase().split(/\s+/u)).not.toContain(word.toLowerCase());
      }
    }
  });

  it('skips invalid lines and starts over without the cards on the table', () => {
    __setCardFileReaderForTests(
      () => '# note\nA,1,2,3,4,5\nB,1,2\nC,1,1,2,3,4\nA,6,7,8,9,0\nD,1,2,3,4,5\n'
    );
    const [a, d] = getCardLibrary('en');
    expect(getCardLibrary('en').map((card) => card.word)).toEqual(['A', 'D']);
    const seen = new Set([a!.id, d!.id]);
    expect(drawCard('en', seen, [a!.id])).toBe(d);
    expect([...seen]).toEqual([d!.id]);
  });
});
