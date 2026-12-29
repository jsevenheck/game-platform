import type { Server } from 'socket.io';
import type { Logger } from 'pino';
import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { clearAllParties, createParty } from '../../../apps/platform/server/party/partyStore';
import type { RoomView } from '../core/src/types';
import { cleanupMatch } from '../server/src/index';
import { __resetRoomStoreForTests, getRoomByCode } from '../server/src/models/room';
import { registerPinselblitz } from '../server/src/socketHandlers';

type Handler = (...args: unknown[]) => void;
type Response = Record<string, any>;

let socketCounter = 0;

function setup(playerIds = ['anna', 'ben', 'clara']) {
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
      gameId: 'pinselblitz',
      matchKey,
      namespace: '/g/pinselblitz',
      startedAt: Date.now(),
      locale: 'de',
    };
  };
  setMatch('match-1');

  let onConnection: (socket: unknown) => void = () => {};
  const views = new Map<string, RoomView>();
  const sockets = new Map<string, any>();
  const boardOps: { socketId: string; data: unknown }[] = [];
  const nsp = {
    use: vi.fn(),
    on: (_event: string, handler: (socket: unknown) => void) => (onConnection = handler),
    to: (socketId: string) => ({
      emit: (event: string, data: RoomView) => {
        if (event === 'roomUpdate') views.set(socketId, data);
        if (event === 'boardOp') boardOps.push({ socketId, data });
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
  registerPinselblitz(
    { of: () => nsp } as unknown as Server,
    '/g/pinselblitz',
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

  return {
    party,
    setMatch,
    join,
    act,
    drop,
    view,
    room,
    open,
    send,
    bound,
    boardOps,
    resumeTokens,
    logger,
  };
}

function startedMatch(playerIds?: string[]) {
  const match = setup(playerIds);
  for (const id of playerIds ?? ['anna', 'ben', 'clara']) match.join(id);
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
    const { join, act } = setup(['anna', 'ben', 'clara', 'emil']);
    expect(join('anna', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    expect(join('nobody')).toMatchObject({ ok: false });
    for (const id of ['anna', 'ben', 'clara']) join(id);
    expect(join('ben', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    act('anna', 'startGame');
    expect(join('emil')).toEqual({ ok: false, error: 'Game already started' });
  });
});

/** Anna draws; Ben and Clara guess. */
function runningTurn() {
  const match = startedMatch();
  expect(match.act('anna', 'chooseWord', { turn: 1, choice: 0 })).toEqual({ ok: true });
  return match;
}
const dot = { type: 'start', color: 1, brush: 1, points: [10, 10] };

describe('actions', () => {
  it('survives malformed payloads without a crash or a state change', () => {
    const { open, send, bound, act, room, logger } = runningTurn();
    const events = [
      'autoJoinRoom',
      'syncAuthority',
      'updateSettings',
      'startGame',
      'chooseWord',
      'draw',
      'getBoard',
      'submitGuess',
      'skipTurn',
      'nextTurn',
    ];
    for (const event of events) {
      for (const payload of [undefined, null, 7, 'x', [], {}, { roomCode: {} }]) {
        expect(send(open(), event, payload)).toMatchObject({ ok: false });
        expect(() => bound.anna.handlers[event](payload)).not.toThrow();
      }
    }
    vi.advanceTimersByTime(1000);
    for (const op of [undefined, null, {}, { type: 'start' }, { ...dot, points: 'x' }])
      expect(act('anna', 'draw', { turn: 1, op })).toMatchObject({ ok: false });
    for (const text of [undefined, {}, 7])
      expect(act('ben', 'submitGuess', { turn: 1, text })).toMatchObject({ ok: false });
    expect(room()).toMatchObject({ phase: 'drawing', currentTurn: 1, guesses: [] });
    expect(room().board.strokes).toEqual([]);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('reserves the host actions for the host', () => {
    const { act } = startedMatch();
    const errors = {
      updateSettings: 'Only host can change settings',
      startGame: 'Only host can start',
      skipTurn: 'Only host can skip a turn',
      nextTurn: 'Only host can advance',
    };
    for (const [event, error] of Object.entries(errors))
      expect(act('ben', event, { turn: 1 })).toEqual({ ok: false, error });
  });

  it('refuses a player who is no longer in the party', () => {
    const { party, act, room } = runningTurn();
    party.members.delete('ben');
    expect(act('ben', 'submitGuess', { turn: 1, text: room().word!.text })).toMatchObject({
      ok: false,
    });
    expect(room().guesses).toEqual([]);
  });

  it('streams the drawing to everyone else and hands out the whole board', () => {
    const { act, bound, boardOps } = runningTurn();
    expect(act('ben', 'draw', { turn: 1, op: dot })).toMatchObject({ ok: false });
    expect(act('anna', 'draw', { turn: 1, op: { ...dot, secret: 1 } })).toEqual({ ok: true });
    expect(boardOps).toEqual(
      ['ben', 'clara'].map((id) => ({ socketId: bound[id].id, data: { turn: 1, op: dot } }))
    );
    expect(act('clara', 'getBoard')).toEqual({
      ok: true,
      turn: 1,
      board: { strokes: [{ color: 1, brush: 1, points: [10, 10] }], cleared: [] },
    });
  });

  it('limits how fast one socket can guess and draw', () => {
    const { act } = runningTurn();
    const last = (count: number, event: string, player: string, payload: object) =>
      Array.from({ length: count }, () => act(player, event, { turn: 1, ...payload })).slice(-2);
    const tooMany = { ok: false, error: 'Too many requests' };
    expect(last(6, 'submitGuess', 'ben', { text: 'xyz' })).toEqual([
      { ok: true, result: 'wrong' },
      tooMany,
    ]);
    expect(last(401, 'draw', 'anna', { op: dot })).toEqual([{ ok: true }, tooMany]);
  });

  it('never logs words or guesses', () => {
    const { act, view, room, logger } = runningTurn();
    const word = room().word!.text;
    expect(view('anna').me.word).toBe(word);
    expect(view('ben').me.word).toBeNull();
    act('ben', 'submitGuess', { turn: 1, text: 'sonderbar' });
    expect(act('ben', 'submitGuess', { turn: 1, text: word })).toEqual({
      ok: true,
      result: 'correct',
    });
    expect(view('ben').me.word).toBe(word);
    act('clara', 'submitGuess', { turn: 1, text: word });
    expect(view('clara')).toMatchObject({ phase: 'reveal', endReason: 'solved' });
    const logged = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls]);
    expect(logged).not.toContain(`"${word}"`);
    expect(logged).not.toContain('sonderbar');
  });
});

describe('clock', () => {
  it('runs a whole turn without any input', () => {
    const { view, room } = startedMatch();
    vi.advanceTimersByTime(15_000);
    expect(view('ben')).toMatchObject({ phase: 'drawing', remainingMs: 80_000 });
    vi.advanceTimersByTime(80_000);
    expect(view('ben')).toMatchObject({ phase: 'reveal', endReason: 'time' });
    vi.advanceTimersByTime(12_000);
    expect(room()).toMatchObject({ phase: 'choosing', currentTurn: 2, drawerId: 'ben' });
  });

  it('stops when the match is cleaned up', () => {
    const { room, logger } = runningTurn();
    const { roomCode } = room();
    cleanupMatch('match-1');
    expect(getRoomByCode(roomCode)).toBeUndefined();
    vi.advanceTimersByTime(300_000);
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe('disconnects', () => {
  it('gives a reloading drawer the turn and the picture back', () => {
    const { act, drop, join, view, room } = runningTurn();
    act('anna', 'draw', { turn: 1, op: dot });
    drop('anna');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1000);
    join('anna');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS);
    expect(view('anna')).toMatchObject({ phase: 'drawing', drawerId: 'anna' });
    expect(view('anna').me.word).toBe(room().word!.text);
    expect(act('anna', 'getBoard').board.strokes).toHaveLength(1);
  });

  it('gives everyone the full grace period after a shared connection loss', () => {
    const { drop, join, room } = runningTurn();
    for (const id of ['anna', 'ben', 'clara']) drop(id);
    vi.advanceTimersByTime(200_000);
    join('ben');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1);
    expect(room()).toMatchObject({ phase: 'drawing', currentTurn: 1 });
    vi.advanceTimersByTime(1);
    expect(room()).toMatchObject({ phase: 'reveal', endReason: 'left' });
  });
});

it('does not repeat words when the same party replays', () => {
  const { setMatch, join, act, room, resumeTokens } = startedMatch();
  const first = room().choices.map((word) => word.id);
  setMatch('match-2');
  for (const id of ['anna', 'ben', 'clara']) {
    delete resumeTokens[id];
    join(id);
  }
  expect(room().matchKey).toBe('match-2');
  act('anna', 'startGame');
  for (const { id } of room().choices) expect(first).not.toContain(id);
  for (const id of first) expect(room().seenWordIds.has(id)).toBe(true);
});
