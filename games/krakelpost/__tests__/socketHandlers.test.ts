import type { Server } from 'socket.io';
import type { Logger } from 'pino';
import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { clearAllParties, createParty } from '../../../apps/platform/server/party/partyStore';
import { DEADLINE_GRACE_MS, MIN_RESUME_MS, TEXT_SECONDS } from '../core/src/constants';
import type { RoomView } from '../core/src/types';
import { __resetRoomStoreForTests, getRoomByCode } from '../server/src/models/room';
import { registerKrakelpost } from '../server/src/socketHandlers';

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
      gameId: 'krakelpost',
      matchKey,
      namespace: '/g/krakelpost',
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
  registerKrakelpost(
    { of: () => nsp } as unknown as Server,
    '/g/krakelpost',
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
    const { join, act, resumeTokens } = setup(['anna', 'ben', 'clara', 'david', 'emil']);
    expect(join('anna', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    expect(join('nobody')).toMatchObject({ ok: false });
    for (const id of ['anna', 'ben', 'clara', 'david']) join(id);
    expect(join('ben', { resumeToken: undefined })).toMatchObject({
      error: 'Resume token required',
    });
    expect(join('ben', { resumeToken: resumeTokens.clara })).toMatchObject({
      error: 'Invalid resume token',
    });
    act('anna', 'startGame');
    expect(join('emil')).toEqual({ ok: false, error: 'Game already started' });
  });
});

const IDS = ['anna', 'ben', 'clara', 'david'];
const STROKES = [{ color: 1, brush: 0, points: [1, 2, 3, 4] }];

/** Hands in a fitting sheet for the player's current task. */
function pass(match: ReturnType<typeof startedMatch>, playerId: string) {
  const { task, step } = match.view(playerId);
  return task?.kind === 'draw'
    ? match.act(playerId, 'submitDrawing', { step, strokes: STROKES })
    : match.act(playerId, 'submitText', { step, text: `Zz ${playerId} ${step}` });
}
function playToReveal() {
  const match = startedMatch();
  for (let step = 0; step < 4; step += 1) {
    for (const id of IDS) expect(pass(match, id)).toEqual({ ok: true });
    vi.advanceTimersByTime(1000);
  }
  return match;
}

describe('actions', () => {
  it('survives malformed payloads without a crash or a state change', () => {
    const { open, send, bound, act, room, logger } = startedMatch();
    const events = [
      'autoJoinRoom',
      'syncAuthority',
      'updateSettings',
      'startGame',
      'submitText',
      'submitDrawing',
      'revealNext',
      'getChain',
    ];
    for (const event of events) {
      for (const payload of [undefined, null, 7, 'x', [], {}, { roomCode: {} }]) {
        expect(send(open(), event, payload)).toMatchObject({ ok: false });
        expect(() => bound.anna.handlers[event](payload)).not.toThrow();
      }
    }
    vi.advanceTimersByTime(1000);
    for (const text of [undefined, null, 5, {}])
      expect(act('ben', 'submitText', { step: 0, text })).toMatchObject({ ok: false });
    expect(room()).toMatchObject({ phase: 'playing', step: 0 });
    expect(room().submissions.size).toBe(0);
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('reserves the host actions for the host', () => {
    const { act } = startedMatch();
    expect(act('ben', 'updateSettings', { chainLength: 3, drawSeconds: 60 })).toEqual({
      ok: false,
      error: 'Only host can change settings',
    });
    expect(act('ben', 'startGame')).toEqual({ ok: false, error: 'Only host can start' });
    expect(act('ben', 'revealNext', { chainIndex: 0, shown: 1 })).toEqual({
      ok: false,
      error: 'Only host can advance',
    });
  });

  it('refuses a player who is no longer in the party', () => {
    const { party, act, room } = startedMatch();
    party.members.delete('clara');
    expect(act('clara', 'submitText', { step: 0, text: 'Zz' })).toMatchObject({ ok: false });
    expect(room().players.find((player) => player.id === 'clara')!.connected).toBe(false);
  });

  it('limits how fast one socket can act', () => {
    const { act } = startedMatch();
    const responses = Array.from({ length: 6 }, () => act('ben', 'submitText', { step: 0 }));
    expect(responses.at(-1)).toEqual({ ok: false, error: 'Too many requests' });
  });

  it('plays through to the end without logging any sheet', () => {
    const { act, view, logger, room } = playToReveal();
    expect(view('ben')).toMatchObject({ phase: 'reveal', task: null, remainingMs: null });
    expect(act('ben', 'getChain', { chainIndex: 0 })).toMatchObject({ ok: false });
    while (room().phase === 'reveal') {
      const { chainIndex, sheets } = view('anna').reveal!;
      // No pause between the clicks: a host may turn the sheets over quickly.
      expect(act('anna', 'revealNext', { chainIndex, shown: sheets.length })).toEqual({ ok: true });
    }
    expect(view('ben').phase).toBe('ended');
    expect(act('ben', 'getChain', { chainIndex: 3 }).sheets).toHaveLength(4);
    expect(act('ben', 'getChain', { chainIndex: 4 })).toEqual({
      ok: false,
      error: 'Chain not found',
    });
    const logged = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls]);
    expect(logged).not.toMatch(/Zz |points/);
  });
});

describe('time', () => {
  it('moves on by itself when players do nothing', () => {
    const { room } = startedMatch();
    vi.advanceTimersByTime((TEXT_SECONDS * 1000 + DEADLINE_GRACE_MS) * 2);
    expect(room().step).toBe(1);
    vi.advanceTimersByTime(10 * 60 * 1000);
    expect(room().phase).toBe('reveal');
  });

  it('stops the timer together with the room', () => {
    startedMatch();
    __resetRoomStoreForTests();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('disconnects', () => {
  it('waits for a reloading player and gives the task back', () => {
    const match = startedMatch();
    for (const id of ['anna', 'ben', 'clara']) pass(match, id);
    match.drop('david');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1000);
    expect(match.room().step).toBe(0);
    expect(match.join('david')).toMatchObject({ ok: true });
    expect(match.view('david').task).toMatchObject({ kind: 'write' });
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS * 2);
    expect(match.room().step).toBe(0);
    match.drop('david');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS);
    expect(match.room().step).toBe(1);
  });

  it('pauses while everyone is gone and gives them time after the return', () => {
    const { drop, join, room, view } = startedMatch();
    vi.advanceTimersByTime(58_000);
    for (const id of IDS) drop(id);
    vi.advanceTimersByTime(5 * 60 * 1000);
    expect(room().step).toBe(0);
    for (const id of IDS) join(id);
    expect(room().step).toBe(0);
    expect(view('anna').remainingMs).toBe(MIN_RESUME_MS);
  });

  it('hands the host role over and back', () => {
    const { drop, join, view } = startedMatch();
    drop('anna');
    expect(view('ben').players.find((player) => player.isHost)?.id).toBe('ben');
    join('anna');
    expect(view('ben').players.find((player) => player.isHost)?.id).toBe('anna');
  });

  it('deletes a room nobody returns to', () => {
    const { drop, room } = startedMatch();
    for (const id of IDS) drop(id);
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(room()).toBeUndefined();
  });
});
