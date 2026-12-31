import {
  checkSkipVoting,
  handleInfiltratorGuess,
  isGuessCorrect,
  resetForNewRound,
  resolveVotes,
  startRound,
  startVoting,
  submitVote,
} from '../server/src/managers/gameManager';
import { sendRoomToPlayer } from '../server/src/managers/broadcastManager';
import { createRoom, deleteRoom } from '../server/src/models/room';
import { createPlayer } from '../server/src/models/player';
import { getWordPairs } from '../server/src/utils/pairLibrary';
import { toComparable } from '../../../apps/platform/server/party/guessMatch';
import type { Room, RoomView } from '../core/src/types';

const codes: string[] = [];
afterEach(() => codes.splice(0).forEach(deleteRoom));

function setup(mode: Room['mode'], seenWords = new Set<string>()): Room {
  const { room } = createRoom('Anna', 's1', 'p1', 'de', seenWords);
  codes.push(room.code);
  for (const id of ['p2', 'p3', 'p4']) {
    const player = createPlayer(id, false, id);
    player.socketId = `socket-${id}`;
    room.players[id] = player;
  }
  room.mode = mode;
  return room;
}

function viewOf(room: Room, playerId: string): RoomView {
  const emit = vi.fn();
  sendRoomToPlayer({ to: () => ({ emit }) } as never, room, playerId);
  return emit.mock.calls[0]![1] as RoomView;
}

const imposterOf = (room: Room) => room.infiltratorIds[0]!;
const civilianOf = (room: Room) => Object.keys(room.players).find((id) => id !== imposterOf(room))!;

function catchImposter(room: Room): void {
  startVoting(room);
  for (const id of Object.keys(room.players))
    if (id !== imposterOf(room)) submitVote(room, id, imposterOf(room));
  resolveVotes(room);
}

describe('undercover mode', () => {
  it('gives the imposter a similar word without telling anyone', () => {
    const room = setup('undercover');
    startRound(room);
    const imposter = viewOf(room, imposterOf(room));
    const civilian = viewOf(room, civilianOf(room));
    expect(imposter.yourWord).toBe(room.decoyWord);
    expect(civilian.yourWord).toBe(room.secretWord);
    expect(imposter.yourWord).not.toBe(civilian.yourWord);
    // Apart from the word itself both views must be identical.
    expect({ ...imposter, yourWord: null }).toEqual({ ...civilian, yourWord: null });
    expect(JSON.stringify(civilian)).not.toContain(room.decoyWord);
    expect(imposter.infiltratorIds).toBeNull();
  });

  it('shows both words after the last guess, not while it is still open', () => {
    const room = setup('undercover');
    startRound(room);
    const [secret, decoy] = [room.secretWord!, room.decoyWord!];
    catchImposter(room);
    expect(viewOf(room, imposterOf(room))).toMatchObject({
      waitingForGuess: true,
      yourWord: decoy,
      secretWord: null,
      decoyWord: null,
    });
    handleInfiltratorGuess(room, decoy);
    expect(room.lastRoundResult).toMatchObject({ winner: 'civilians', decoyWord: decoy });
    expect(viewOf(room, 'p2')).toMatchObject({ secretWord: secret, decoyWord: decoy });
  });

  it('has no similar word in a round without an imposter', () => {
    const room = setup('undercover');
    room.infiltratorCount = 0;
    startRound(room);
    startVoting(room);
    submitVote(room, 'p1', 'p2');
    resolveVotes(room);
    expect(viewOf(room, 'p1').decoyWord).toBeNull();
    expect(room.lastRoundResult!.decoyWord).toBeNull();
  });
});

describe('words and pairs', () => {
  it.each(['classic', 'undercover'] as const)('does not repeat within a party: %s', (mode) => {
    const seen = new Set<string>();
    const total = mode === 'classic' ? 0 : getWordPairs('de').length;
    const drawn: string[] = [];
    for (let match = 0; match < 2; match += 1) {
      const room = setup(mode, seen);
      if (mode === 'classic') room.wordLibrary = ['A1', 'B2', 'C3', 'D4', 'E5', 'F6'];
      const rounds = (total || room.wordLibrary.length) / 2;
      for (let round = 0; round < Math.floor(rounds); round += 1) {
        resetForNewRound(room);
        startRound(room);
        drawn.push([room.secretWord, room.decoyWord].sort().join('|'));
      }
    }
    expect(new Set(drawn).size).toBe(drawn.length);
  });

  it.each(['de', 'en'] as const)('bundles valid pairs that stay apart when typed: %s', (locale) => {
    const pairs = getWordPairs(locale);
    expect(pairs.length).toBeGreaterThan(100);
    for (const [first, second] of pairs) {
      expect(toComparable(first)).not.toBe(toComparable(second));
    }
  });
});

describe('isGuessCorrect', () => {
  const room = (secretWord: string, decoyWord: string | null = null) =>
    ({ secretWord, decoyWord }) as Room;

  it.each([
    ['Kühlschrank', 'der kuehlschrank'],
    ['Kühlschrank', 'Külschrank'],
    ['U-Bahn', 'ubahn'],
    ['Fußball', 'fussball'],
    ['Ice Cream', 'icecream'],
  ])('accepts for %s: %s', (secret, guess) => {
    expect(isGuessCorrect(room(secret), guess)).toBe(true);
  });

  it.each([
    ['Hund', 'Hand'],
    ['Kühlschrank', 'Schrank'],
    ['Apfel', '?'],
  ])('rejects for %s: %s', (secret, guess) => {
    expect(isGuessCorrect(room(secret), guess)).toBe(false);
  });

  it('never accepts the own similar word, however close it is', () => {
    expect(isGuessCorrect(room('Tannen', 'Tonnen'), 'Tonnen')).toBe(false);
  });
});

describe('checkSkipVoting', () => {
  it('needs the current vote and at least one ballot', () => {
    const room = setup('classic');
    startRound(room);
    expect(checkSkipVoting(room, 1)).toBe('The game has already moved on');
    startVoting(room);
    expect(checkSkipVoting(room, 1)).toBe('At least 1 player must have voted first');
    submitVote(room, 'p1', 'p2');
    expect(checkSkipVoting(room, 2)).toBe('The game has already moved on');
    expect(checkSkipVoting(room, 1)).toBeNull();
  });
});
