import { describe, expect, it } from 'vitest';
import type { ScoutCard } from '../core/src/deck';
import type { Room } from '../core/src/types';
import {
  currentTurnPlayerId,
  getTurnKey,
  playCards,
  skipWaiting,
  startGame,
  startTrick,
} from '../server/src/managers/trickManager';
import { createRoom } from '../server/src/models/room';
import { createPlayer } from '../server/src/models/player';
import { registerScout } from '../server/src/socketHandlers';
import { startMatch, type Register } from '../../../apps/platform/__tests__/helpers/gameMatch';

const MOVED_ON = 'The game has already moved on';

function card(id: string, playValue: number): ScoutCard {
  return { id, kind: 'scout', playValue, scoutPoints: playValue, flipped: false };
}

/** A running round without a turn yet; rows are given by player id, first one leads. */
function makeRoom(rows: Record<string, number[]>): Room {
  const ids = Object.keys(rows);
  const { room } = createRoom(ids[0]!, 'socket', ids[0]!);
  for (const id of ids.slice(1)) {
    room.players[id] = createPlayer(id, false, id);
    room.players[id]!.connected = true;
    room.playerOrder.push(id);
  }
  startGame(room);
  room.totalRounds = 1;
  for (const id of ids) {
    room.players[id]!.row = rows[id]!.map((value, index) => card(`${id}${index}`, value));
  }
  return room;
}

const rowOf = (room: Room, id: string) => room.players[id]!.row.map((entry) => entry.playValue);

describe('Scout skipWaiting', () => {
  it('keeps the row of everyone who has not chosen and starts the round', () => {
    const room = makeRoom({ a: [1, 5], b: [2, 6], c: [3, 7] });
    expect(skipWaiting(room, getTurnKey(room))).toBeNull();
    expect(rowOf(room, 'b')).toEqual([2, 6]);
    expect(room.trick).not.toBeNull();
  });

  it('opens with the first card for an idle leader', () => {
    const room = makeRoom({ a: [4, 9], b: [2, 6], c: [3, 7] });
    startTrick(room, 'a');
    expect(skipWaiting(room, getTurnKey(room))).toBeNull();
    expect(room.trick!.currentPlay!.cards.map((entry) => entry.playValue)).toEqual([4]);
    expect(currentTurnPlayerId(room.trick)).toBe('b');
  });

  it('scouts the left card to the end of the row and pays the owner', () => {
    const room = makeRoom({ a: [4, 5, 9], b: [2, 6], c: [3, 7] });
    startTrick(room, 'a');
    playCards(room, 'a', 0, 2);
    expect(skipWaiting(room, getTurnKey(room))).toBeNull();
    expect(rowOf(room, 'b')).toEqual([2, 6, 4]);
    expect(room.players.a!.scoutTokens).toBe(1);
    expect(currentTurnPlayerId(room.trick)).toBe('c');
  });

  it('shows the smallest possible set with two players instead of spending tokens', () => {
    const room = makeRoom({ a: [4, 9, 9], b: [8, 8, 6] });
    startTrick(room, 'a');
    playCards(room, 'a', 0, 1);
    expect(skipWaiting(room, getTurnKey(room))).toBeNull();
    expect(rowOf(room, 'b')).toEqual([8, 6]);
    expect(room.players.b!.scoutTokens).toBe(3);
    expect(currentTurnPlayerId(room.trick)).toBe('a');
  });

  it('scouts with two players until the turn ends', () => {
    const room = makeRoom({ a: [9, 9, 3], b: [1, 5] });
    startTrick(room, 'a');
    playCards(room, 'a', 0, 2);
    expect(skipWaiting(room, getTurnKey(room))).toBeNull();
    // One 9 is taken, the other cannot be beaten, so it is taken too; then the first card opens.
    expect(room.players.b!.scoutTokens).toBe(1);
    expect(rowOf(room, 'b')).toEqual([5, 9, 9]);
    expect(currentTurnPlayerId(room.trick)).toBe('a');
  });

  it('ignores a click meant for an earlier step', () => {
    const room = makeRoom({ a: [4, 9], b: [2, 6], c: [3, 7] });
    startTrick(room, 'a');
    const key = getTurnKey(room);
    playCards(room, 'a', 0, 1);
    expect(skipWaiting(room, key)).toBe(MOVED_ON);
    expect(rowOf(room, 'b')).toEqual([2, 6]);
  });

  it.each([2, 3, 4, 5])('is host-only and moves a match of %i on with every click', (count) => {
    const ids = ['a', 'b', 'c', 'd', 'e'].slice(0, count);
    const match = startMatch('scout', registerScout as unknown as Register, ids);
    expect(match.act('a', 'startGame')).toEqual({ ok: true });
    const view = () => match.emissions.filter((e) => e.event === 'roomUpdate').at(-1)!.payload;

    expect(match.act('b', 'skipWaiting', { turnKey: view().turnKey })).toEqual({
      ok: false,
      error: 'Only host can skip waiting',
    });
    expect(match.act('a', 'skipWaiting', { turnKey: 7 })).toMatchObject({ ok: false });

    // If the host skipped everyone forever, taken and opened cards could circulate, so no end is
    // required here; what matters is that no step ever gets stuck.
    for (let click = 0; click < 300 && view().phase === 'playing'; click++) {
      const { turnKey } = view();
      expect(match.act('a', 'skipWaiting', { turnKey })).toEqual({ ok: true });
      expect(view().turnKey === turnKey && view().phase === 'playing').toBe(false);
    }
  });
});
