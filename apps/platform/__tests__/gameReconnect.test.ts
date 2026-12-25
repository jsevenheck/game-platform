import type { Server } from 'socket.io';
import {
  clearAllParties,
  createParty,
  getPartyByActiveMatch,
} from '../../../apps/platform/server/party/partyStore';
import { createComponentLogger } from '../../../apps/platform/server/logging/logger';
import { registerBlackout } from '../../../games/blackout/server/src/socketHandlers';
import { getRoom as getBlackoutRoom } from '../../../games/blackout/server/src/models/room';
import { registerBluffQuiz } from '../../../games/bluff-quiz/server/src/socketHandlers';
import { registerEstimate } from '../../../games/estimate/server/src/socketHandlers';
import { registerFlip7 } from '../../../games/flip7/server/src/socketHandlers';
import { getRoom as getFlip7Room } from '../../../games/flip7/server/src/models/room';
import { registerHerdMentality } from '../../../games/herd-mentality/server/src/socketHandlers';
import { registerGame as registerImposter } from '../../../games/imposter/server/src/handlers/socketHandlers';
import { getRoom as getImposterRoom } from '../../../games/imposter/server/src/models/room';
import { registerKrakelpost } from '../../../games/krakelpost/server/src/socketHandlers';
import { registerFingerzeig } from '../../../games/fingerzeig/server/src/socketHandlers';
import { registerPeilung } from '../../../games/peilung/server/src/socketHandlers';
import { registerWortsperre } from '../../../games/wortsperre/server/src/socketHandlers';
import { registerKritzelagent } from '../../../games/kritzelagent/server/src/socketHandlers';
import { registerScout } from '../../../games/scout/server/src/socketHandlers';
import { getRoom as getScoutRoom } from '../../../games/scout/server/src/models/room';
import { currentTurnPlayerId } from '../../../games/scout/server/src/managers/trickManager';
import { registerGame as registerSecretSignals } from '../../../games/secret-signals/server/src/handlers/socketHandlers';
import { getRoom as getSecretSignalsRoom } from '../../../games/secret-signals/server/src/models/room';

/**
 * Cross-game regressions around disconnects and reconnects, driven through the
 * real handlers, room stores and party authorization of each game.
 */

type Handler = (...args: any[]) => void;
type Register = (io: Server) => void;

let socketCounter = 0;
let matchCounter = 0;

function startMatch(gameId: string, register: Register, playerIds: string[]) {
  const matchKey = `match-${gameId}-${++matchCounter}`;
  const [hostId, ...guestIds] = playerIds as [string, ...string[]];
  const { party, hostResumeToken } = createParty(hostId, `Name ${hostId}`, `party-${matchKey}`);
  const tokens: Record<string, string> = { [hostId]: hostResumeToken };
  for (const playerId of guestIds) {
    tokens[playerId] = `token-${matchKey}-${playerId}`;
    party.members.set(playerId, {
      playerId,
      name: `Name ${playerId}`,
      connected: true,
      socketId: `party-${matchKey}-${playerId}`,
      resumeToken: tokens[playerId]!,
    });
  }
  party.status = 'in-match';
  party.activeMatch = { gameId, matchKey, namespace: `/g/${gameId}`, startedAt: Date.now() };
  expect(getPartyByActiveMatch(matchKey, gameId)).toBe(party);

  let onConnection: ((socket: any) => void) | undefined;
  const sockets = new Map<string, any>();
  const emissions: Array<{ target: string; event: string; payload: any }> = [];
  const nsp = {
    use: vi.fn(),
    on: (event: string, handler: (socket: any) => void) => {
      if (event === 'connection') onConnection = handler;
    },
    to: (target: string) => ({
      emit: (event: string, payload: unknown) => emissions.push({ target, event, payload }),
    }),
    in: () => ({ socketsLeave: vi.fn() }),
    sockets,
  };
  register({ of: () => nsp } as unknown as Server);

  const bound: Record<string, any> = {};
  const resumeTokens: Record<string, string> = {};
  let roomCode = '';

  function openSocket() {
    const handlers: Record<string, Handler> = {};
    const socket = {
      id: `game-socket-${++socketCounter}`,
      data: {},
      handshake: { auth: {} },
      on: (event: string, handler: Handler) => {
        handlers[event] = handler;
      },
      onAny: vi.fn(),
      emit: vi.fn(),
      join: vi.fn(),
      leave: vi.fn(),
      disconnect: vi.fn(),
      handlers,
    };
    sockets.set(socket.id, socket);
    onConnection!(socket);
    return socket;
  }

  /** Joins with the stored tokens; `overrides` replaces parts of the payload. */
  function tryJoin(playerId: string, overrides: Record<string, unknown> = {}) {
    const socket = openSocket();
    let response: any;
    socket.handlers.autoJoinRoom!(
      {
        sessionId: matchKey,
        playerId,
        joinToken: tokens[playerId],
        resumeToken: resumeTokens[playerId],
        ...overrides,
      },
      (res: unknown) => (response = res)
    );
    return { socket, response };
  }

  function join(playerId: string) {
    const { socket, response } = tryJoin(playerId);
    expect(response).toMatchObject({ ok: true });
    resumeTokens[playerId] = response.resumeToken;
    roomCode = response.roomCode;
    bound[playerId] = socket;
  }

  function drop(playerId: string) {
    bound[playerId].handlers.disconnect('transport close');
    sockets.delete(bound[playerId].id);
  }

  function act(playerId: string, event: string, payload: Record<string, unknown> = {}) {
    let response: any;
    bound[playerId].handlers[event]({ roomCode, playerId, ...payload }, (res: unknown) => {
      response = res;
    });
    return response;
  }

  for (const playerId of playerIds) join(playerId);
  return { join, tryJoin, drop, act, openSocket, roomCode, bound, tokens, emissions };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  clearAllParties();
  vi.clearAllTimers();
  vi.useRealTimers();
});

const testLogger = createComponentLogger('game-server');

// The platform joinToken alone decides who may take a seat. A lost or stale
// game token (e.g. the join response never arrived) must not lock anyone out.
describe.each([
  ['blackout', registerBlackout],
  ['imposter', registerImposter],
  ['secret-signals', registerSecretSignals],
  ['flip7', registerFlip7],
  ['scout', registerScout],
  ['estimate', (io: Server) => registerEstimate(io, '/g/estimate', testLogger)],
  ['kritzelagent', (io: Server) => registerKritzelagent(io, '/g/kritzelagent')],
  ['herd-mentality', (io: Server) => registerHerdMentality(io, '/g/herd-mentality', testLogger)],
  ['bluff-quiz', (io: Server) => registerBluffQuiz(io, '/g/bluff-quiz', testLogger)],
  ['krakelpost', (io: Server) => registerKrakelpost(io, '/g/krakelpost', testLogger)],
  ['fingerzeig', (io: Server) => registerFingerzeig(io, '/g/fingerzeig', testLogger)],
  ['peilung', (io: Server) => registerPeilung(io, '/g/peilung', testLogger)],
  ['wortsperre', (io: Server) => registerWortsperre(io, '/g/wortsperre', testLogger)],
] as const)('%s autoJoinRoom for an existing seat', (gameId, register) => {
  const start = () => startMatch(gameId, register as Register, ['a', 'b', 'c', 'd', 'e']);

  it.each([
    ['missing', undefined],
    ['stale', 'stale-token'],
  ])('lets a player back in with a %s game token', (_label, resumeToken) => {
    const match = start();
    match.drop('b');
    const { response } = match.tryJoin('b', { resumeToken });
    expect(response).toMatchObject({ ok: true, roomCode: match.roomCode, playerId: 'b' });
  });

  it.each([
    ['missing', undefined],
    ['wrong', 'wrong-token'],
  ])('rejects a %s platform token even with the valid game token', (_label, joinToken) => {
    const match = start();
    expect(match.tryJoin('b', { joinToken }).response).toMatchObject({ ok: false });
  });

  it('rejects the platform token of another member', () => {
    const match = start();
    const { response } = match.tryJoin('b', { joinToken: match.tokens.c });
    expect(response).toMatchObject({ ok: false });
  });

  it('keeps the seat connected when the superseded socket closes', () => {
    const match = start();
    const previous = match.bound.a;
    const { socket } = match.tryJoin('a', { resumeToken: undefined });
    match.bound.a = socket;
    previous.handlers.disconnect('transport close');
    const [event, payload] =
      gameId === 'secret-signals' ? ['assignTeam', { team: 'red' }] : ['startGame', {}];
    expect(match.act('a', event as string, payload as Record<string, unknown>)?.ok).toBe(true);
  });
});

describe('imposter', () => {
  function startVoting() {
    const match = startMatch('imposter', registerImposter, ['a', 'b', 'c', 'd']);
    const room = getImposterRoom(match.roomCode)!;
    expect(match.act('a', 'startGame')).toEqual({ ok: true });
    while (room.phase === 'description') {
      match.act(room.currentDescriberId!, 'submitDescription', { description: 'clue' });
    }
    vi.advanceTimersByTime(room.discussionDurationMs + 1);
    expect(room.phase).toBe('voting');
    return { match, room };
  }

  it('resolves the vote when the last missing voter disconnects', () => {
    const { match, room } = startVoting();
    match.act('a', 'submitVote', { targetId: 'b' });
    match.act('b', 'submitVote', { targetId: 'a' });
    match.act('c', 'submitVote', { targetId: 'a' });
    expect(room.phase).toBe('voting');

    match.drop('d');
    expect(room.phase).toBe('voting'); // a page reload must not cost the vote

    vi.advanceTimersByTime(15_000);
    expect(room.phase).not.toBe('voting');
  });

  it('keeps the vote open when everyone drops', () => {
    const { match, room } = startVoting();
    match.act('a', 'submitVote', { targetId: 'b' });
    for (const playerId of ['b', 'c', 'd', 'a']) match.drop(playerId);
    vi.advanceTimersByTime(15_000);
    expect(room.phase).toBe('voting');
    expect(room.votes).toEqual({ a: 'b' });
  });

  it('skips a describer who disconnected before their turn', () => {
    const match = startMatch('imposter', registerImposter, ['a', 'b', 'c', 'd']);
    const room = getImposterRoom(match.roomCode)!;
    match.act('a', 'startGame');
    const [first, second, third] = room.descriptionOrder as [string, string, string];

    match.drop(second);
    expect(room.currentDescriberId).toBe(first);
    vi.advanceTimersByTime(15_000);
    match.act(first, 'submitDescription', { description: 'clue' });

    expect(room.currentDescriberId).toBe(third);
    expect(room.descriptions[second]).toBe('');
  });

  it('gives a describer who reloads the page their turn back', () => {
    const match = startMatch('imposter', registerImposter, ['a', 'b', 'c', 'd']);
    const room = getImposterRoom(match.roomCode)!;
    match.act('a', 'startGame');
    const describer = room.currentDescriberId!;

    match.drop(describer);
    vi.advanceTimersByTime(3_000);
    match.join(describer);
    vi.advanceTimersByTime(15_000);

    expect(room.currentDescriberId).toBe(describer);
    expect(room.descriptions[describer]).toBeUndefined();
  });

  it('moves on when a describer stays away', () => {
    const match = startMatch('imposter', registerImposter, ['a', 'b', 'c', 'd']);
    const room = getImposterRoom(match.roomCode)!;
    match.act('a', 'startGame');
    const [first, second] = room.descriptionOrder as [string, string];

    match.drop(first);
    expect(room.currentDescriberId).toBe(first);
    vi.advanceTimersByTime(15_000);

    expect(room.currentDescriberId).toBe(second);
    expect(room.descriptions[first]).toBe('');
  });

  it('keeps votes secret while the vote is open, even if a voter disconnects', () => {
    const { match, room } = startVoting();
    match.act('a', 'submitVote', { targetId: 'b' });
    match.drop('d');
    match.act('b', 'submitVote', { targetId: 'a' });
    match.act('c', 'submitVote', { targetId: 'a' });
    expect(room.phase).toBe('voting');

    const lastState = match.emissions
      .filter(({ target, event }) => target === match.bound.a.id && event === 'roomState')
      .at(-1)!.payload;
    expect(lastState.submittedVoteIds).toHaveLength(3);
    expect(Object.values(lastState.votes ?? {})).toEqual([]);
  });

  it('does not use up clue turns while nobody is connected', () => {
    const match = startMatch('imposter', registerImposter, ['a', 'b', 'c', 'd']);
    const room = getImposterRoom(match.roomCode)!;
    match.act('a', 'startGame');
    // The current describer leaves last, so the others' turns are still open.
    for (const playerId of [...room.descriptionOrder].reverse()) match.drop(playerId);
    expect(room.phase).toBe('description');
    const cluesAfterDrop = { ...room.descriptions };

    vi.advanceTimersByTime(15_000);
    expect(room.descriptions).toEqual(cluesAfterDrop);
  });

  it('rejects votes for inherited object keys', () => {
    const { match, room } = startVoting();
    expect(match.act('a', 'submitVote', { targetId: '__proto__' })).toMatchObject({ ok: false });
    expect(room.votes).toEqual({});
  });
});

describe.each([
  ['imposter', registerImposter],
  ['secret-signals', registerSecretSignals],
  ['blackout', registerBlackout],
] as const)('%s resumePlayer', (gameId, register) => {
  it.each(['__proto__', 'constructor'])('rejects the inherited key %s', (playerId) => {
    const match = startMatch(gameId, register as Register, ['a', 'b', 'c', 'd']);
    const attacker = match.openSocket();
    const respond = vi.fn();
    try {
      attacker.handlers.resumePlayer!({ roomCode: match.roomCode, playerId }, respond);
      expect(respond).toHaveBeenCalledWith(expect.objectContaining({ ok: false }));
      expect(({} as Record<string, unknown>).socketId).toBeUndefined();
      expect(({} as Record<string, unknown>).connected).toBeUndefined();
    } finally {
      delete (Object.prototype as any).socketId;
      delete (Object.prototype as any).connected;
      delete (Object as any).socketId;
      delete (Object as any).connected;
    }
  });
});

describe('blackout', () => {
  function playRoundWonByB() {
    const match = startMatch('blackout', registerBlackout as Register, ['a', 'b', 'c']);
    const room = getBlackoutRoom(match.roomCode)!;
    match.act('a', 'startGame');
    match.act('a', 'revealCategory');
    match.act('a', 'selectWinner', { winnerId: 'b' });
    vi.advanceTimersByTime(60_000);
    expect(room.phase).toBe('playing');
    expect(room.hostId).toBe('b');
    expect(room.currentRound!.readerId).toBe('b');
    return { match, room };
  }

  it('keeps the round winner as reader and host when another player reconnects', () => {
    const { match, room } = playRoundWonByB();
    match.drop('c');
    match.join('c');
    expect(room.hostId).toBe('b');
    expect(room.players.b!.isHost).toBe(true);
    expect(room.currentRound!.readerId).toBe('b');
  });

  it('keeps host and reader on the same connected player after the reader drops', () => {
    const { match, room } = playRoundWonByB();
    for (const playerId of ['b', 'a', 'c']) match.drop(playerId);
    match.join('c');
    expect(room.hostId).toBe('c');
    expect(room.currentRound!.readerId).toBe('c');
    match.join('a');
    expect(room.currentRound!.readerId).toBe(room.hostId);
  });

  it('does not change a finished round while its result is shown', () => {
    const match = startMatch('blackout', registerBlackout as Register, ['a', 'b', 'c']);
    const room = getBlackoutRoom(match.roomCode)!;
    match.act('a', 'startGame');
    match.act('a', 'revealCategory');
    match.act('a', 'selectWinner', { winnerId: 'b' });
    expect(room.phase).toBe('roundEnd');
    match.act('b', 'rerollPrompt');
    expect(room.currentRound!.winnerId).toBe('b');
    expect(room.currentRound!.revealed).toBe(true);
  });
});

describe('turn-based games after everyone dropped', () => {
  it('flip7 plays on when the current player does not come back', () => {
    const match = startMatch('flip7', registerFlip7 as Register, ['a', 'b', 'c']);
    const room = getFlip7Room(match.roomCode)!;
    match.act('a', 'startGame');
    for (const playerId of ['a', 'b', 'c']) match.drop(playerId);
    const round = room.currentRound!;
    const waitingFor = round.pendingAction?.drawerId ?? round.turnOrder[round.currentTurnIndex]!;
    for (const playerId of ['a', 'b', 'c']) if (playerId !== waitingFor) match.join(playerId);

    const stillWaiting = () => {
      const current = room.currentRound!;
      return (
        room.phase === 'playing' &&
        current.roundEndReason === null &&
        (current.pendingAction?.drawerId ?? current.turnOrder[current.currentTurnIndex]) ===
          waitingFor
      );
    };
    expect(stillWaiting()).toBe(true); // a short grace period to reconnect
    vi.advanceTimersByTime(15_000);
    expect(stillWaiting()).toBe(false);
  });

  it('scout plays on when the current player does not come back', () => {
    const match = startMatch('scout', registerScout as Register, ['a', 'b', 'c']);
    const room = getScoutRoom(match.roomCode)!;
    match.act('a', 'startGame');
    for (const playerId of ['a', 'b', 'c']) match.act(playerId, 'flipRow', { flip: false });
    for (const playerId of ['a', 'b', 'c']) match.drop(playerId);
    const waitingFor = currentTurnPlayerId(room.trick)!;
    for (const playerId of ['a', 'b', 'c']) if (playerId !== waitingFor) match.join(playerId);
    expect(currentTurnPlayerId(room.trick)).toBe(waitingFor);
    vi.advanceTimersByTime(15_000);
    expect(currentTurnPlayerId(room.trick)).not.toBe(waitingFor);
  });
});

describe('secret-signals', () => {
  function lobby(playerIds: string[]) {
    const match = startMatch('secret-signals', registerSecretSignals, playerIds);
    return { match, room: getSecretSignalsRoom(match.roomCode)! };
  }

  function startGame() {
    const { match, room } = lobby(['a', 'b', 'c', 'd']);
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
    return { match, room };
  }

  it('logs the cards revealed this turn, not the last ones on the board', () => {
    const { match, room } = startGame();
    const [director, agent] = room.currentTurnTeam === 'red' ? ['a', 'b'] : ['c', 'd'];
    const team = room.currentTurnTeam!;
    // Earlier reveal of the same team, late on the board.
    const own = room.board.flatMap((card, index) => (card.type === team ? [index] : []));
    const late = own.at(-1)!;
    const early = own[0]!;
    match.act(director!, 'giveSignal', { word: 'ONE', number: 1 });
    match.act(agent!, 'revealCard', { cardIndex: late });
    match.act(agent!, 'endTurn');
    match.act('a', 'skipGuessRound'); // other team
    match.act(director!, 'giveSignal', { word: 'TWO', number: 1 });
    match.act(agent!, 'revealCard', { cardIndex: early });
    match.act(agent!, 'endTurn');

    expect(room.log.at(-1)!.signal.word).toBe('TWO');
    expect(room.log.at(-1)!.revealedCards.map((card) => card.word)).toEqual([
      room.board[early]!.word,
    ]);
  });

  it('frees the director seat of a player who disconnected in the lobby', () => {
    const { match, room } = lobby(['a', 'b', 'c', 'd', 'e']);
    match.act('b', 'assignTeam', { team: 'red' });
    match.act('b', 'assignRole', { role: 'director' });
    match.act('c', 'assignTeam', { team: 'red' });
    expect(match.act('c', 'assignRole', { role: 'director' })).toMatchObject({ ok: false });
    match.drop('b');
    expect(match.act('c', 'assignRole', { role: 'director' })).toEqual({ ok: true });
    expect(room.players.b!.role).toBeNull();
  });

  it('rejects fractional numbers and oversized signals', () => {
    const { match, room } = lobby(['a', 'b', 'c', 'd']);
    expect(match.act('a', 'setTeamCount', { teamCount: 2.5 })).toMatchObject({ ok: false });
    expect(room.teamCount).toBe(2);
    const game = startGame();
    const director = game.room.currentTurnTeam === 'red' ? 'a' : 'c';
    const signal = (payload: object) => game.match.act(director, 'giveSignal', { ...payload });
    expect(signal({ word: 'TEST', number: 1.5 })).toMatchObject({ ok: false });
    expect(signal({ word: 'X'.repeat(500), number: 1 })).toMatchObject({ ok: false });
  });
});
