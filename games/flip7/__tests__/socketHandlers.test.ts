import type { Mock } from 'vitest';
import {
  clearAllParties,
  createParty as createPartySession,
} from '../../../apps/platform/server/party/partyStore';

vi.mock('../server/src/models/room', () => ({
  createRoom: vi.fn(),
  getRoom: vi.fn(),
  setSessionToRoom: vi.fn(),
  getSessionRoom: vi.fn(),
  // Returns undefined (no active party found) by default, so
  // syncRoomHostFromActiveParty's resync is a no-op in these tests unless a
  // test overrides it — matching "no live party" rather than crashing.
  getRoomSession: vi.fn(),
  clearRoomCleanup: vi.fn(),
  deleteRoom: vi.fn(),
  scheduleRoomCleanup: vi.fn(),
}));

vi.mock('../server/src/managers/broadcastManager', () => ({
  broadcastRoom: vi.fn(),
  sendRoomToPlayer: vi.fn(),
}));

vi.mock('nanoid', () => ({
  nanoid: vi.fn(() => 'mock-id'),
}));

import type { Room } from '../core/src/types';
import { registerFlip7 } from '../server/src/socketHandlers';
import {
  createRoom,
  getRoom,
  setSessionToRoom,
  getSessionRoom,
  getRoomSession,
} from '../server/src/models/room';
import { deleteSocketIndex, setSocketIndex } from '../server/src/models/player';

type HandlerMap = Record<string, (...args: unknown[]) => void>;

function makeRoom(code: string, playerId: string, socketId: string, name = 'Host'): Room {
  return {
    code,
    ownerId: playerId,
    hostId: playerId,
    phase: 'lobby',
    players: {
      [playerId]: {
        id: playerId,
        name,
        resumeToken: `resume-${playerId}`,
        totalScore: 0,
        connected: true,
        isHost: true,
        socketId,
      },
    },
    targetScore: 200,
    currentRound: null,
    roundHistory: [],
    winnerIds: [],
  };
}

function makeNamespace() {
  const middleware: Array<(socket: unknown, next: (err?: Error) => void) => void> = [];
  let connectionHandler: ((socket: unknown) => void) | undefined;

  const nsp = {
    use(fn: (socket: unknown, next: (err?: Error) => void) => void) {
      middleware.push(fn);
      return nsp;
    },
    on(event: string, handler: (socket: unknown) => void) {
      if (event === 'connection') connectionHandler = handler;
      return nsp;
    },
    to: vi.fn(() => ({ emit: vi.fn() })),
    sockets: new Map<string, { leave: Mock; disconnect: Mock }>(),
  };

  return {
    nsp,
    connect(socket: unknown) {
      for (const fn of middleware) fn(socket, () => {});
      connectionHandler?.(socket);
    },
  };
}

function makeSocket(id: string, auth?: Record<string, string>) {
  const handlers: HandlerMap = {};
  return {
    id,
    data: {} as Record<string, string>,
    handshake: { auth: auth ?? {} },
    join: vi.fn(),
    leave: vi.fn(),
    disconnect: vi.fn(),
    on(event: string, handler: (...args: unknown[]) => void) {
      handlers[event] = handler;
      return this;
    },
    off: vi.fn(),
    handlers,
  };
}

function makeIo(nsp: ReturnType<typeof makeNamespace>['nsp']) {
  return { of: vi.fn(() => nsp) };
}

describe('registerFlip7 — autoJoinRoom', () => {
  function setupParty(playerId, name, matchKey = 'session-1') {
    const { party, hostResumeToken } = createPartySession(playerId, name, 'party-socket');
    party.status = 'in-match';
    party.activeMatch = { gameId: 'flip7', matchKey, namespace: '/g/flip7', startedAt: Date.now() };
    return hostResumeToken;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    clearAllParties();
  });

  it('creates a new room when session is unknown', () => {
    const joinToken = setupParty('player-1', 'Host');
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-1');
    ns.connect(socket);

    const mockRoom = makeRoom('ABCD', 'player-1', 'socket-1');
    (getSessionRoom as Mock).mockReturnValue(undefined);
    (createRoom as Mock).mockReturnValue({
      room: mockRoom,
      hostId: 'player-1',
      resumeToken: 'token-abc',
    });

    const cb = vi.fn();
    socket.handlers['autoJoinRoom']?.(
      { sessionId: 'session-1', name: 'Host', playerId: 'player-1', isHost: true, joinToken },
      cb
    );

    expect(createRoom).toHaveBeenCalledWith('Host', 'socket-1', 'player-1');
    expect(setSessionToRoom).toHaveBeenCalledWith('session-1', 'ABCD');
    expect(cb).toHaveBeenCalledWith({
      ok: true,
      roomCode: 'ABCD',
      playerId: 'player-1',
      resumeToken: 'token-abc',
    });
  });

  it('rejoins an existing player whose client lost the game resume token', () => {
    const joinToken = setupParty('player-1', 'Host');
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-2');
    ns.connect(socket);

    const room = makeRoom('ABCD', 'player-1', 'socket-old');
    (getSessionRoom as Mock).mockReturnValue('ABCD');
    (getRoom as Mock).mockReturnValue(room);

    const cb = vi.fn();
    socket.handlers['autoJoinRoom']?.(
      { sessionId: 'session-1', name: 'Host', playerId: 'player-1', joinToken },
      cb
    );

    expect(cb).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, roomCode: 'ABCD', playerId: 'player-1' })
    );
  });

  it('rejoins an existing player whose client holds a stale game resume token', () => {
    const joinToken = setupParty('player-1', 'Host');
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-2');
    ns.connect(socket);

    const room = makeRoom('ABCD', 'player-1', 'socket-old');
    (getSessionRoom as Mock).mockReturnValue('ABCD');
    (getRoom as Mock).mockReturnValue(room);

    const cb = vi.fn();
    socket.handlers['autoJoinRoom']?.(
      {
        sessionId: 'session-1',
        name: 'Host',
        playerId: 'player-1',
        joinToken,
        resumeToken: 'stale-token',
      },
      cb
    );

    expect(cb).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, roomCode: 'ABCD', playerId: 'player-1' })
    );
  });

  it('rejoins with correct resume token', () => {
    const joinToken = setupParty('player-1', 'Host');
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-new');
    ns.nsp.sockets.set('socket-old', { leave: vi.fn(), disconnect: vi.fn() });
    ns.connect(socket);

    const room = makeRoom('ABCD', 'player-1', 'socket-old');
    setSocketIndex('socket-old', 'ABCD', 'player-1');
    (getSessionRoom as Mock).mockReturnValue('ABCD');
    (getRoom as Mock).mockReturnValue(room);

    const cb = vi.fn();
    socket.handlers['autoJoinRoom']?.(
      {
        sessionId: 'session-1',
        name: 'Host',
        playerId: 'player-1',
        joinToken,
        resumeToken: 'resume-player-1',
      },
      cb
    );

    expect(cb).toHaveBeenCalledWith(
      expect.objectContaining({ ok: true, roomCode: 'ABCD', playerId: 'player-1' })
    );
    deleteSocketIndex('socket-old');
  });

  it('rejects when name already taken in lobby', () => {
    const joinToken = setupParty('player-2', 'Alice');
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-3');
    ns.connect(socket);

    const room = makeRoom('ABCD', 'player-1', 'socket-1', 'Alice');
    (getSessionRoom as Mock).mockReturnValue('ABCD');
    (getRoom as Mock).mockReturnValue(room);

    const cb = vi.fn();
    socket.handlers['autoJoinRoom']?.(
      { sessionId: 'session-1', name: 'Alice', playerId: 'player-2', joinToken },
      cb
    );

    expect(cb).toHaveBeenCalledWith({ ok: false, error: 'Name already taken' });
  });
});

describe('registerFlip7 — startGame', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // F6 regression: verifyIsHost previously trusted the room's own (possibly
  // stale) hostId without re-checking the live platform party — so a host
  // transfer at the party level wasn't reflected in the room until the next
  // join/disconnect event.
  it('resyncs host from the active party before authorizing startGame', () => {
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const room = makeRoom('ABCD', 'player-host', 'socket-host');
    room.players['p2'] = { ...room.players['player-host'], id: 'p2', name: 'B', socketId: null };
    room.players['p3'] = {
      ...room.players['player-host'],
      id: 'p3',
      name: 'New Host',
      socketId: 'socket-newhost',
      isHost: false,
    };
    (getRoom as Mock).mockReturnValue(room);

    // The platform party's host is now 'p3', not the room's stale 'player-host'.
    const { party } = createPartySession('p3', 'New Host', 'party-socket');
    party.status = 'in-match';
    party.activeMatch = {
      gameId: 'flip7',
      matchKey: 'session-resync',
      namespace: '/g/flip7',
      startedAt: Date.now(),
    };
    (getRoomSession as Mock).mockReturnValue('session-resync');

    setSocketIndex('socket-host', 'ABCD', 'player-host');
    setSocketIndex('socket-newhost', 'ABCD', 'p3');

    const staleHostSocket = makeSocket('socket-host');
    ns.connect(staleHostSocket);
    const staleCb = vi.fn();
    staleHostSocket.handlers['startGame']?.({ roomCode: 'ABCD' }, staleCb);
    expect(staleCb).toHaveBeenCalledWith({ ok: false, error: 'Only host can start' });

    const newHostSocket = makeSocket('socket-newhost');
    ns.connect(newHostSocket);
    const newHostCb = vi.fn();
    newHostSocket.handlers['startGame']?.({ roomCode: 'ABCD' }, newHostCb);
    expect(newHostCb).not.toHaveBeenCalledWith(
      expect.objectContaining({ error: 'Only host can start' })
    );
    expect(room.hostId).toBe('p3');

    clearAllParties();
    deleteSocketIndex('socket-host');
    deleteSocketIndex('socket-newhost');
  });

  it('rejects startGame if not host', () => {
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-nothost');
    ns.connect(socket);

    const room = makeRoom('ABCD', 'player-host', 'socket-host');
    // Add enough players
    room.players['p2'] = { ...room.players['player-host'], id: 'p2', name: 'B', socketId: null };
    room.players['p3'] = { ...room.players['player-host'], id: 'p3', name: 'C', socketId: null };
    (getRoom as Mock).mockReturnValue(room);
    // socket-nothost is not indexed to this room
    // verifyIsHost will return false

    const cb = vi.fn();
    socket.handlers['startGame']?.({ roomCode: 'ABCD' }, cb);

    expect(cb).toHaveBeenCalledWith({ ok: false, error: 'Only host can start' });
  });

  it('rejects startGame with fewer than 3 players', () => {
    const ns = makeNamespace();
    const io = makeIo(ns.nsp);
    registerFlip7(io as never, '/g/flip7');

    const socket = makeSocket('socket-host');
    ns.connect(socket);

    // Room with only 2 players
    const room = makeRoom('ABCD', 'player-host', 'socket-host');
    room.players['p2'] = {
      ...room.players['player-host'],
      id: 'p2',
      name: 'Bob',
      socketId: 'socket-p2',
      isHost: false,
    };
    (getRoom as Mock).mockReturnValue(room);
    setSocketIndex('socket-host', 'ABCD', 'player-host');

    const cb = vi.fn();
    socket.handlers['startGame']?.({ roomCode: 'ABCD' }, cb);

    expect(cb).toHaveBeenCalledWith({ ok: false, error: 'Need at least 3 players' });

    deleteSocketIndex('socket-host');
  });
});

describe('registerFlip7 — setTargetScore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  function setup() {
    const ns = makeNamespace();
    registerFlip7(makeIo(ns.nsp) as never, '/g/flip7');
    const hostSocket = makeSocket('socket-host');
    const guestSocket = makeSocket('socket-guest');
    ns.connect(hostSocket);
    ns.connect(guestSocket);
    const room = makeRoom('ABCD', 'player-host', 'socket-host');
    room.players['p2'] = {
      ...room.players['player-host'],
      id: 'p2',
      name: 'Bob',
      socketId: 'socket-guest',
      isHost: false,
    };
    (getRoom as Mock).mockReturnValue(room);
    setSocketIndex('socket-host', 'ABCD', 'player-host');
    setSocketIndex('socket-guest', 'ABCD', 'p2');
    return { room, hostSocket, guestSocket };
  }

  afterEach(() => {
    deleteSocketIndex('socket-host');
    deleteSocketIndex('socket-guest');
  });

  it('lets the host change the target score in the lobby', () => {
    const { room, hostSocket } = setup();
    const cb = vi.fn();
    hostSocket.handlers['setTargetScore']?.({ roomCode: 'ABCD', targetScore: 300 }, cb);
    expect(cb).toHaveBeenCalledWith({ ok: true });
    expect(room.targetScore).toBe(300);
  });

  it('rejects a non-host', () => {
    const { room, guestSocket } = setup();
    const cb = vi.fn();
    guestSocket.handlers['setTargetScore']?.({ roomCode: 'ABCD', targetScore: 300 }, cb);
    expect(cb).toHaveBeenCalledWith({
      ok: false,
      error: 'Only host can change the target score',
    });
    expect(room.targetScore).toBe(200);
  });

  it('rejects values outside the allowed range or step', () => {
    const { room, hostSocket } = setup();
    for (const targetScore of [0, 50, 550, 125, 200.5, Number.NaN, Infinity, -200]) {
      const cb = vi.fn();
      hostSocket.handlers['setTargetScore']?.({ roomCode: 'ABCD', targetScore }, cb);
      expect(cb).toHaveBeenCalledTimes(1);
      expect(cb.mock.calls[0]![0]).toMatchObject({ ok: false });
    }
    expect(room.targetScore).toBe(200);
  });

  it('rejects malformed payloads without throwing', () => {
    const { room, hostSocket } = setup();
    for (const payload of [
      undefined,
      null,
      { roomCode: 'ABCD' },
      { roomCode: 'ABCD', targetScore: '300' },
      { roomCode: 'ABCD', targetScore: null },
      { roomCode: 42, targetScore: 300 },
    ]) {
      const cb = vi.fn();
      expect(() => hostSocket.handlers['setTargetScore']?.(payload, cb)).not.toThrow();
      expect(cb).toHaveBeenCalledWith({ ok: false, error: 'Invalid request' });
    }
    expect(room.targetScore).toBe(200);
  });

  it('rejects changes once the game has started', () => {
    const { room, hostSocket } = setup();
    room.phase = 'playing';
    const cb = vi.fn();
    hostSocket.handlers['setTargetScore']?.({ roomCode: 'ABCD', targetScore: 300 }, cb);
    expect(cb).toHaveBeenCalledWith({
      ok: false,
      error: 'Cannot change target score in phase playing',
    });
    expect(room.targetScore).toBe(200);
  });
});
