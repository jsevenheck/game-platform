import type { Server } from 'socket.io';
import type { Logger } from 'pino';
import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { clearAllParties, createParty } from '../../../apps/platform/server/party/partyStore';
import type { RoomView } from '../core/src/types';
import { cleanupMatch } from '../server/src/index';
import { __resetRoomStoreForTests, getRoomByCode } from '../server/src/models/room';
import { registerWortsperre } from '../server/src/socketHandlers';

type Handler = (...args: unknown[]) => void;
type Response = Record<string, any>;

let socketCounter = 0;

function setup(playerIds = ['anna', 'ben', 'clara', 'david']) {
  const [hostId, ...guests] = playerIds as [string, ...string[]];
  const { party, hostResumeToken } = createParty(hostId, hostId, 'party-host');
  const joinTokens: Record<string, string> = { [hostId]: hostResumeToken };
  for (const playerId of guests) {
    joinTokens[playerId] = `join-${playerId}`;
    party.members.set(playerId, {
      playerId,
      name: playerId,
      connected: true,
      socketId: `party-${playerId}`,
      resumeToken: joinTokens[playerId]!,
    });
  }
  const setMatch = (matchKey: string) => {
    party.status = 'in-match';
    party.activeMatch = {
      gameId: 'wortsperre',
      matchKey,
      namespace: '/g/wortsperre',
      startedAt: Date.now(),
      locale: 'de',
    };
  };
  setMatch('match-1');

  let onConnection: (socket: unknown) => void = () => {};
  const views = new Map<string, RoomView>();
  const sockets = new Map<string, any>();
  const nsp = {
    use: vi.fn(),
    on: (_event: string, handler: (socket: unknown) => void) => (onConnection = handler),
    to: (socketId: string) => ({
      emit: (event: string, data: RoomView) => {
        if (event === 'roomUpdate') views.set(socketId, data);
      },
    }),
    sockets,
  };
  const logger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
    child: vi.fn().mockReturnThis(),
  };
  registerWortsperre(
    { of: () => nsp } as unknown as Server,
    '/g/wortsperre',
    logger as unknown as Logger
  );

  const bound: Record<string, any> = {};
  const resumeTokens: Record<string, string> = {};
  let roomCode = '';

  function open() {
    const handlers: Record<string, Handler> = {};
    const socket = {
      id: `socket-${++socketCounter}`,
      data: {},
      handshake: { auth: {} },
      on: (event: string, handler: Handler) => (handlers[event] = handler),
      onAny: vi.fn(),
      join: vi.fn(),
      leave: vi.fn(),
      disconnect: vi.fn(),
      handlers,
    };
    sockets.set(socket.id, socket);
    onConnection(socket);
    return socket;
  }
  function send(socket: { handlers: Record<string, Handler> }, event: string, payload: unknown) {
    let response: Response = {};
    socket.handlers[event]!(payload, (res: Response) => (response = res));
    return response;
  }
  function join(playerId: string, overrides: Record<string, unknown> = {}) {
    const socket = open();
    const response = send(socket, 'autoJoinRoom', {
      sessionId: party.activeMatch!.matchKey,
      playerId,
      joinToken: joinTokens[playerId],
      resumeToken: resumeTokens[playerId],
      ...overrides,
    });
    if (response.ok) {
      bound[playerId] = socket;
      resumeTokens[playerId] = response.resumeToken;
      roomCode = response.roomCode;
    }
    return response;
  }
  const act = (playerId: string, event: string, payload: object = {}) =>
    send(bound[playerId], event, { roomCode, ...payload });
  const drop = (playerId: string) => bound[playerId].handlers.disconnect('transport close');
  const view = (playerId: string) => views.get(bound[playerId].id)!;
  const room = () => getRoomByCode(roomCode)!;

  return { party, setMatch, join, act, drop, view, room, open, send, bound, resumeTokens, logger };
}

function startedMatch(playerIds?: string[]) {
  const match = setup(playerIds);
  for (const id of playerIds ?? ['anna', 'ben', 'clara', 'david']) match.join(id);
  expect(match.act('anna', 'startGame')).toEqual({ ok: true });
  return match;
}

beforeEach(() => {
  vi.useFakeTimers();
  __resetRoomStoreForTests();
  clearAllParties();
});
afterEach(() => {
  __resetRoomStoreForTests();
  clearAllParties();
  vi.useRealTimers();
});

describe('joining', () => {
  it('takes identity, host role and language from the party', () => {
    const { join, view, room } = setup();
    join('anna');
    expect(join('ben', { name: 'Hacker', isHost: true })).toMatchObject({ ok: true });
    expect(view('ben').players).toMatchObject([
      { id: 'anna', isHost: true },
      { id: 'ben', name: 'ben', isHost: false },
    ]);
    expect(room().locale).toBe('de');
  });

  it('rejects wrong tokens, unknown players and late joiners', () => {
    const { join, act } = setup(['anna', 'ben', 'clara', 'david', 'emil']);
    expect(join('anna', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    expect(join('nobody')).toMatchObject({ ok: false });
    for (const id of ['anna', 'ben', 'clara', 'david']) join(id);
    expect(join('ben', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    act('anna', 'startGame');
    expect(join('emil')).toEqual({ ok: false, error: 'Game already started' });
  });
});

/** Players join in turn, so Anna and Clara form team a, Ben and David team b. */
function runningTurn() {
  const match = startedMatch();
  expect(match.act('anna', 'startTurn', { turn: 1 })).toEqual({ ok: true });
  return match;
}

describe('actions', () => {
  it('survives malformed payloads without a crash or a state change', () => {
    const { open, send, bound, act, room, logger } = runningTurn();
    const events = [
      'autoJoinRoom',
      'syncAuthority',
      'updateSettings',
      'switchTeam',
      'shuffleTeams',
      'startGame',
      'startTurn',
      'markCard',
      'correctCard',
      'skipExplainer',
      'nextTurn',
    ];
    for (const event of events) {
      for (const payload of [undefined, null, 7, 'x', [], {}, { roomCode: {} }]) {
        expect(send(open(), event, payload)).toMatchObject({ ok: false });
        expect(() => bound.anna.handlers[event](payload)).not.toThrow();
      }
    }
    const cardId = room().card!.id;
    for (const payload of [
      { cardId },
      { cardId, outcome: 'open' },
      { cardId, outcome: '__proto__' },
      { cardId: {}, outcome: 'correct' },
      { outcome: 'correct' },
    ]) {
      expect(act('anna', 'markCard', payload)).toMatchObject({ ok: false });
    }
    expect(room()).toMatchObject({ phase: 'explaining', scores: { a: 0, b: 0 }, turnCards: [] });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('reserves the host actions for the host', () => {
    const { act } = startedMatch();
    const errors = {
      updateSettings: 'Only host can change settings',
      shuffleTeams: 'Only host can shuffle the teams',
      startGame: 'Only host can start',
      correctCard: 'Only host can correct a card',
      skipExplainer: 'Only host can skip the explainer',
      nextTurn: 'Only host can advance',
    };
    for (const [event, error] of Object.entries(errors)) {
      expect(act('ben', event, {})).toEqual({ ok: false, error });
    }
  });

  it('refuses a player who is no longer in the party', () => {
    const { party, act, room } = runningTurn();
    party.members.delete('ben');
    expect(act('ben', 'markCard', { cardId: room().card!.id, outcome: 'buzzed' })).toMatchObject({
      ok: false,
    });
    expect(room().scores.a).toBe(0);
  });

  it('limits how fast one socket can act', () => {
    const { act } = startedMatch();
    const responses = Array.from({ length: 21 }, () => act('ben', 'startTurn', { turn: 1 }));
    expect(responses.at(-1)).toEqual({ ok: false, error: 'Too many requests' });
  });

  it('sends the card to the explainer and the other team only, and never logs it', () => {
    const { act, view, room, logger } = runningTurn();
    const { id, word } = room().card!;
    for (const playerId of ['anna', 'ben', 'david']) {
      expect(view(playerId).me.card?.word).toBe(word);
    }
    expect(view('clara').me.card).toBeNull();
    expect(JSON.stringify(view('clara'))).not.toContain(word);
    act('anna', 'markCard', { cardId: id, outcome: 'correct' });
    expect(view('clara')).toMatchObject({ scores: { a: 1, b: 0 }, turnCards: [{ word }] });
    const logged = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls]);
    expect(logged).not.toContain(word);
  });
});

describe('clock', () => {
  it('ends the turn on time and goes on with the other team', () => {
    const { act, view, room } = runningTurn();
    vi.advanceTimersByTime(20_000);
    act('ben', 'syncAuthority');
    expect(view('ben').remainingMs).toBe(40_000);
    vi.advanceTimersByTime(40_000);
    expect(view('ben')).toMatchObject({
      phase: 'turnEnd',
      remainingMs: null,
      turnCards: [{ outcome: 'open' }],
    });
    expect(act('anna', 'nextTurn')).toEqual({ ok: true });
    expect(room()).toMatchObject({ phase: 'ready', currentTurn: 2, explainerId: 'ben' });
  });

  it('stops when the match is cleaned up', () => {
    const { room, logger } = runningTurn();
    const { roomCode } = room();
    cleanupMatch('match-1');
    expect(getRoomByCode(roomCode)).toBeUndefined();
    vi.advanceTimersByTime(120_000);
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe('disconnects', () => {
  it('gives a reloading explainer the turn back, but lets a teammate replace one who stays away', () => {
    const { drop, join, room } = startedMatch();
    drop('anna');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1000);
    expect(join('anna')).toMatchObject({ ok: true });
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS * 2);
    expect(room()).toMatchObject({ phase: 'ready', explainerId: 'anna' });
    drop('anna');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS);
    expect(room()).toMatchObject({ phase: 'ready', currentTurn: 1, explainerId: 'clara' });
  });

  it('gives everyone the full grace period after a shared connection loss', () => {
    const { drop, join, room } = startedMatch();
    for (const id of ['anna', 'ben', 'clara', 'david']) drop(id);
    vi.advanceTimersByTime(60_000);
    join('ben');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1);
    expect(room().currentTurn).toBe(1);
    vi.advanceTimersByTime(1);
    expect(room()).toMatchObject({ currentTurn: 2, explainerId: 'ben' });
  });

  it('shows the running clock to someone who comes back', () => {
    const { drop, join, view } = runningTurn();
    drop('anna');
    vi.advanceTimersByTime(15_000);
    join('anna');
    expect(view('anna')).toMatchObject({ phase: 'explaining', remainingMs: 45_000 });
    expect(view('anna').me.card).not.toBeNull();
  });
});

it('does not repeat cards when the same party replays', () => {
  const { setMatch, join, act, room, resumeTokens } = runningTurn();
  const first = room().card!.id;
  setMatch('match-2');
  for (const id of ['anna', 'ben', 'clara', 'david']) {
    delete resumeTokens[id];
    join(id);
  }
  expect(room().matchKey).toBe('match-2');
  act('anna', 'startGame');
  act('anna', 'startTurn', { turn: 1 });
  expect(room().card!.id).not.toBe(first);
  expect(room().seenCardIds.has(first)).toBe(true);
});
