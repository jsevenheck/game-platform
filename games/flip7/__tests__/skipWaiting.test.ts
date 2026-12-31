import {
  getTurnKey,
  playerHit,
  playerStay,
  skipWaiting,
  startRound,
} from '../server/src/managers/roundManager';
import { registerFlip7 } from '../server/src/socketHandlers';
import type { Card } from '../core/src/deck';
import type { Room } from '../core/src/types';
import { startMatch, type Register } from '../../../apps/platform/__tests__/helpers/gameMatch';

const MOVED_ON = 'The game has already moved on';
const IDS = ['p1', 'p2', 'p3'];

/** p1 is on turn; everyone holds one number card. */
function readyRoom(deck: Card[] = []): Room {
  const room: Room = {
    code: 'TEST',
    ownerId: 'p1',
    hostId: 'p1',
    phase: 'playing',
    players: Object.fromEntries(
      IDS.map((id) => [
        id,
        {
          id,
          name: id,
          resumeToken: id,
          totalScore: 0,
          connected: true,
          isHost: id === 'p1',
          socketId: null,
        },
      ])
    ),
    targetScore: 200,
    currentRound: null,
    roundHistory: [],
    winnerIds: [],
  };
  startRound(room);
  const round = room.currentRound!;
  Object.assign(round, { phase: 'playing', pendingAction: null, currentTurnIndex: 0 });
  Object.assign(round, { roundEndReason: null, resumeTurnIndex: null });
  IDS.forEach((id, index) => {
    Object.assign(round.players[id]!, {
      status: 'active',
      numberCards: [index + 1],
      modifierAdds: [],
      hasX2: false,
      hasSecondChance: false,
      flipThreeRemaining: 0,
      deferredActions: [],
    });
  });
  if (deck.length) round.deck = [...deck].reverse();
  return room;
}

const number = (value: number): Card => ({ kind: 'number', value }) as Card;

describe('Flip 7 skipWaiting', () => {
  it('stays for the idle player, who keeps their cards', () => {
    const room = readyRoom();
    const round = room.currentRound!;
    expect(skipWaiting(room, getTurnKey(round))).toBeNull();
    expect(round.players.p1).toMatchObject({ status: 'stayed', numberCards: [1] });
    expect(round.turnOrder[round.currentTurnIndex]).toBe('p2');
  });

  it('draws for a player whose empty hand does not allow staying', () => {
    const room = readyRoom([number(9)]);
    const round = room.currentRound!;
    round.players.p1!.numberCards = [];
    expect(skipWaiting(room, getTurnKey(round))).toBeNull();
    expect(round.players.p1).toMatchObject({ status: 'active', numberCards: [9] });
    expect(round.turnOrder[round.currentTurnIndex]).toBe('p2');
  });

  it('resolves an open Flip Three on the drawer and draws all three cards', () => {
    const room = readyRoom([number(7), number(8), number(9), number(10)]);
    const round = room.currentRound!;
    round.pendingAction = { drawerId: 'p1', action: 'flipThree', eligibleTargets: [...IDS] };
    expect(skipWaiting(room, getTurnKey(round))).toBeNull();
    expect(round.players.p1).toMatchObject({ status: 'active', numberCards: [1, 7, 8, 9] });
    expect(round.players.p1!.flipThreeRemaining).toBe(0);
    expect(round.turnOrder[round.currentTurnIndex]).toBe('p2');
  });

  it('ignores a click meant for an earlier step', () => {
    const room = readyRoom([number(9)]);
    const round = room.currentRound!;
    const afterHit = getTurnKey(round);
    playerHit(room, 'p1');
    expect(skipWaiting(room, afterHit)).toBe(MOVED_ON);
    const afterStay = getTurnKey(round);
    playerStay(room, 'p2');
    expect(skipWaiting(room, afterStay)).toBe(MOVED_ON);
    expect(round.players.p3!.status).toBe('active');
  });

  it('is host-only and carries a whole round to its end', () => {
    vi.useFakeTimers();
    try {
      const match = startMatch('flip7', registerFlip7 as unknown as Register, IDS);
      expect(match.act('p1', 'startGame')).toEqual({ ok: true });
      const round = () =>
        match.emissions.filter((e) => e.event === 'roomUpdate').at(-1)!.payload.currentRound;

      expect(match.act('p2', 'skipWaiting', { turnKey: round().turnKey })).toEqual({
        ok: false,
        error: 'Only host can skip waiting',
      });
      expect(match.act('p1', 'skipWaiting', { turnKey: 7 })).toMatchObject({ ok: false });

      let clicks = 0;
      while (round().roundEndReason === null) {
        expect(match.act('p1', 'skipWaiting', { turnKey: round().turnKey })).toEqual({ ok: true });
        expect(++clicks).toBeLessThan(30);
      }
      expect(match.act('p1', 'skipWaiting', { turnKey: round().turnKey })).toEqual({
        ok: false,
        error: MOVED_ON,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
