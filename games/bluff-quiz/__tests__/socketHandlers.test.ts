import type { Server } from 'socket.io';
import type { Logger } from 'pino';
import { ABSENT_PLAYER_GRACE_MS } from '../../../apps/platform/server/party/gameAuth';
import { clearAllParties, createParty } from '../../../apps/platform/server/party/partyStore';
import type { RoomView } from '../core/src/types';
import { __resetRoomStoreForTests, getRoomByCode } from '../server/src/models/room';
import { registerBluffQuiz } from '../server/src/socketHandlers';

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
      gameId: 'bluff-quiz',
      matchKey,
      namespace: '/g/bluff-quiz',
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
  registerBluffQuiz(
    { of: () => nsp } as unknown as Server,
    '/g/bluff-quiz',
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
    const { join, act } = setup(['anna', 'ben', 'clara', 'david']);
    expect(join('anna', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    expect(join('nobody')).toMatchObject({ ok: false });
    for (const id of ['anna', 'ben', 'clara']) join(id);
    expect(join('ben', { joinToken: 'wrong' })).toMatchObject({ ok: false });
    act('anna', 'startGame');
    expect(join('david')).toEqual({ ok: false, error: 'Game already started' });
  });
});

describe('actions', () => {
  it('survives malformed payloads without a crash or a state change', () => {
    const { open, send, bound, act, room, logger } = startedMatch();
    const events = [
      'autoJoinRoom',
      'syncAuthority',
      'updateSettings',
      'startGame',
      'submitBluff',
      'submitVote',
      'skipWaiting',
      'nextRound',
    ];
    for (const event of events) {
      for (const payload of [undefined, null, 7, 'x', [], {}, { roomCode: {} }]) {
        expect(send(open(), event, payload)).toMatchObject({ ok: false });
        expect(() => bound.anna.handlers[event](payload)).not.toThrow();
      }
    }
    for (const mode of [5, {}, 'constructor']) {
      const res = act('anna', 'updateSettings', { totalRounds: 3, mode });
      expect(res).toEqual({ ok: false, error: 'Invalid request' });
    }
    for (const bluff of [undefined, null, 5, {}, ['a']]) {
      expect(act('ben', 'submitBluff', { bluff })).toMatchObject({ ok: false });
    }
    expect(act('anna', 'skipWaiting', { phase: {}, round: '1' })).toMatchObject({ ok: false });
    expect(room()).toMatchObject({ phase: 'writing', currentRound: 1 });
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('reserves the host actions for the host', () => {
    const { act } = startedMatch();
    const errors = {
      updateSettings: 'Only host can change settings',
      startGame: 'Only host can start',
      skipWaiting: 'Only host can skip waiting',
      nextRound: 'Only host can advance',
    };
    for (const [event, error] of Object.entries(errors)) {
      expect(act('ben', event, { totalRounds: 3, phase: 'writing', round: 1 })).toEqual({
        ok: false,
        error,
      });
    }
  });

  it('refuses a player who is no longer in the party', () => {
    const { party, act, room } = startedMatch();
    party.members.delete('clara');
    expect(act('clara', 'submitBluff', { bluff: 'Zz clara' })).toMatchObject({ ok: false });
    expect(room().players.find((player) => player.id === 'clara')!.connected).toBe(false);
  });

  it('limits how fast one socket can act', () => {
    const { act } = startedMatch();
    const responses = Array.from({ length: 21 }, () => act('ben', 'submitBluff', { bluff: '' }));
    expect(responses.at(-1)).toEqual({ ok: false, error: 'Too many requests' });
  });

  it('plays a round and never logs bluffs or the answer', () => {
    const { act, view, room, logger } = startedMatch();
    for (const id of ['anna', 'ben', 'clara']) {
      expect(act(id, 'submitBluff', { bluff: `Zz ${id}` })).toEqual({ ok: true });
    }
    const truth = room().options.find((option) => option.isTruth)!;
    for (const id of ['anna', 'ben', 'clara']) act(id, 'submitVote', { optionId: truth.id });
    expect(view('ben')).toMatchObject({ phase: 'reveal' });
    expect(view('ben').scores.map((score) => score.points)).toEqual([2, 2, 2]);
    const logged = JSON.stringify([logger.info.mock.calls, logger.warn.mock.calls]);
    expect(logged).not.toMatch(/Zz /);
    expect(logged).not.toContain(truth.text);
  });
});

describe('disconnects', () => {
  it('does not cost a reloading player the bluff, but moves on after the grace period', () => {
    const { act, drop, join, room } = startedMatch();
    act('anna', 'submitBluff', { bluff: 'Zz anna' });
    act('ben', 'submitBluff', { bluff: 'Zz ben' });
    drop('clara');
    expect(room().phase).toBe('writing');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1000);
    expect(join('clara')).toMatchObject({ ok: true });
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS * 2);
    expect(room().phase).toBe('writing');
    drop('clara');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS);
    expect(room().phase).toBe('voting');
  });

  it('gives everyone the full grace period after a shared connection loss', () => {
    const { act, drop, join, room } = startedMatch();
    act('anna', 'submitBluff', { bluff: 'Zz anna' });
    for (const id of ['anna', 'ben', 'clara']) drop(id);
    vi.advanceTimersByTime(60_000);
    expect(room().phase).toBe('writing');
    join('anna');
    vi.advanceTimersByTime(ABSENT_PLAYER_GRACE_MS - 1);
    expect(room().phase).toBe('writing');
    vi.advanceTimersByTime(1);
    expect(room().phase).toBe('voting');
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
    for (const id of ['anna', 'ben', 'clara']) drop(id);
    vi.advanceTimersByTime(30 * 60 * 1000);
    expect(room()).toBeUndefined();
  });
});

it('does not repeat questions when the same party replays', () => {
  const { setMatch, join, act, room, resumeTokens } = startedMatch();
  const first = room().question!.id;
  setMatch('match-2');
  for (const id of ['anna', 'ben', 'clara']) {
    delete resumeTokens[id];
    join(id);
  }
  act('anna', 'startGame');
  expect(room().matchKey).toBe('match-2');
  expect(room().questionDeck.map((question) => question.id)).not.toContain(first);
});
