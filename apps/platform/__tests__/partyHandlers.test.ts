import type { Server } from 'socket.io';
import { registerPartyHandlers, resetPartyActionRateLimit } from '../server/party/partyHandlers';
import {
  getParty,
  getPartyByInviteCode,
  getPartyBySocket,
  getAllParties,
  deleteParty,
  clearPartyCleanup,
} from '../server/party/partyStore';
import {
  getJoinablePublicPartiesSnapshot,
  PUBLIC_LOBBIES_ROOM,
} from '../server/party/publicLobbies';

vi.mock('nanoid', () => {
  let counter = 0;
  return {
    nanoid: (size?: number) => `id-${size ?? 0}-${++counter}`,
  };
});

// Hoisted so the same mock fn instance is visible both inside the
// vi.mock factory below and in tests that assert on it (e.g. F7's
// cleanupMatch-on-idle-expiry regression test).
const { cleanupMatchMock } = vi.hoisted(() => ({ cleanupMatchMock: vi.fn() }));

vi.mock('../server/registry/index', () => ({
  getGame: (gameId: string) => {
    if (gameId === 'test-game') {
      return {
        definition: { id: 'test-game', name: 'Test', minPlayers: 2, maxPlayers: 10 },
        registerServer: vi.fn(),
        cleanupMatch: cleanupMatchMock,
      };
    }
    return undefined;
  },
}));

type Handler = (...args: any[]) => void;

function createNamespace() {
  let connectionHandler: ((socket: any) => void) | undefined;
  // Stable per-room emit mocks so tests can assert broadcasts to specific rooms.
  const toMocks = new Map<string, { emit: ReturnType<typeof vi.fn> }>();
  return {
    on: vi.fn((event: string, handler: (socket: any) => void) => {
      if (event === 'connection') connectionHandler = handler;
    }),
    to: vi.fn((room: string) => {
      if (!toMocks.has(room)) toMocks.set(room, { emit: vi.fn() });
      return toMocks.get(room)!;
    }),
    getConnectionHandler: () => connectionHandler,
    toMocks,
    sockets: new Map<string, ReturnType<typeof createSocket>>(),
  };
}

function createSocket(id: string) {
  const handlers: Record<string, Handler> = {};
  return {
    id,
    on: vi.fn((event: string, handler: Handler) => {
      handlers[event] = handler;
    }),
    join: vi.fn(),
    leave: vi.fn(),
    emit: vi.fn(),
    handlers,
  };
}

function setup() {
  const namespace = createNamespace();
  const io = { of: vi.fn(() => namespace) } as unknown as Server;
  registerPartyHandlers(io);
  const connectionHandler = namespace.getConnectionHandler()!;
  return { io, namespace, connectionHandler };
}

function connectSocket(ctx: ReturnType<typeof setup>, socketId: string) {
  const socket = createSocket(socketId);
  ctx.namespace.sockets.set(socketId, socket);
  ctx.connectionHandler(socket);
  return socket;
}

function watchersEmit(ctx: ReturnType<typeof setup>) {
  return ctx.namespace.toMocks.get(PUBLIC_LOBBIES_ROOM)!.emit;
}

describe('partyHandlers', () => {
  const partyIds: string[] = [];

  afterEach(() => {
    vi.useRealTimers();
    resetPartyActionRateLimit();
    cleanupMatchMock.mockClear();
    for (const id of partyIds) {
      clearPartyCleanup(id);
      deleteParty(id);
    }
    partyIds.length = 0;
  });

  function createPartyViaSocket(ctx: ReturnType<typeof setup>, socketId: string, name = 'Host') {
    const socket = connectSocket(ctx, socketId);
    const cb = vi.fn();
    socket.handlers.createParty({ playerName: name }, cb);
    const res = cb.mock.calls[0][0];
    if (res.ok) partyIds.push(res.partyView.partyId);
    return { socket, res };
  }

  // ────────────────────────────────────────────────────────────────
  // createParty / joinParty basics
  // ────────────────────────────────────────────────────────────────

  it('creates a party and returns valid state', () => {
    const ctx = setup();
    const { res } = createPartyViaSocket(ctx, 'sock-1');
    expect(res.ok).toBe(true);
    expect(res.partyView.status).toBe('lobby');
    expect(res.partyView.members).toHaveLength(1);
    expect(res.playerId).toBeTruthy();
    expect(res.resumeToken).toBeTruthy();
  });

  it('rejects a second creation and expires the original party after disconnect', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');
    socket.handlers.setPartyPublic({ playerId: res.playerId, isPublic: true }, vi.fn());
    const count = getAllParties().length;
    const cb = vi.fn();
    socket.handlers.createParty({ playerName: 'Another host' }, cb);
    expect(cb).toHaveBeenCalledExactlyOnceWith({ ok: false, error: 'Already in a party' });
    expect(getAllParties()).toHaveLength(count);
    expect(getPartyBySocket(socket.id)?.partyId).toBe(res.partyView.partyId);
    socket.handlers.disconnect();
    expect(getJoinablePublicPartiesSnapshot()).toHaveLength(0);
    expect(getParty(res.partyView.partyId)?.members.get(res.playerId)?.connected).toBe(false);
    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(getParty(res.partyView.partyId)).toBeUndefined();
  });

  it('rejects cross-party join and resume without altering either membership', () => {
    const ctx = setup();
    const { socket, res: first } = createPartyViaSocket(ctx, 'sock-1');
    const { res: second } = createPartyViaSocket(ctx, 'sock-2');
    const joinCb = vi.fn();
    socket.handlers.joinParty(
      { inviteCode: second.partyView.inviteCode, playerName: 'Other' },
      joinCb
    );
    expect(joinCb).toHaveBeenCalledExactlyOnceWith({ ok: false, error: 'Already in a party' });
    const resumeCb = vi.fn();
    socket.handlers.resumeParty(
      {
        inviteCode: second.partyView.inviteCode,
        playerId: second.playerId,
        resumeToken: second.resumeToken,
      },
      resumeCb
    );
    expect(resumeCb).toHaveBeenCalledExactlyOnceWith({ ok: false, error: 'Already in a party' });
    expect(getPartyBySocket(socket.id)?.partyId).toBe(first.partyView.partyId);
    expect(getParty(second.partyView.partyId)?.members.size).toBe(1);
    expect(getParty(second.partyView.partyId)?.members.get(second.playerId)?.socketId).toBe(
      'sock-2'
    );
  });

  it('allows idempotent same-session resume but rejects another identity on the same socket', () => {
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');
    const cb = vi.fn();
    socket.handlers.resumeParty(
      {
        inviteCode: res.partyView.inviteCode,
        playerId: res.playerId,
        resumeToken: res.resumeToken,
      },
      cb
    );
    expect(cb.mock.calls[0][0].ok).toBe(true);
    const other = connectSocket(ctx, 'sock-2');
    const joined = vi.fn();
    other.handlers.joinParty({ inviteCode: res.partyView.inviteCode, playerName: 'Other' }, joined);
    const member = joined.mock.calls[0][0];
    const rejected = vi.fn();
    socket.handlers.resumeParty(
      {
        inviteCode: res.partyView.inviteCode,
        playerId: member.playerId,
        resumeToken: member.resumeToken,
      },
      rejected
    );
    expect(rejected).toHaveBeenCalledExactlyOnceWith({ ok: false, error: 'Already in a party' });
  });

  it('removes a replaced socket from the old party room and ignores its later disconnect', () => {
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');
    const replacement = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    replacement.handlers.resumeParty(
      {
        inviteCode: res.partyView.inviteCode,
        playerId: res.playerId,
        resumeToken: res.resumeToken,
      },
      cb
    );
    expect(cb.mock.calls[0][0].ok).toBe(true);
    expect(socket.leave).toHaveBeenCalledWith(res.partyView.partyId);
    expect(getPartyBySocket(socket.id)).toBeUndefined();
    socket.handlers.disconnect();
    expect(getParty(res.partyView.partyId)?.members.get(res.playerId)).toMatchObject({
      connected: true,
      socketId: replacement.id,
    });
  });

  it('rejects party creation with empty name', () => {
    const ctx = setup();
    const socket = connectSocket(ctx, 'sock-1');
    const cb = vi.fn();
    socket.handlers.createParty({ playerName: '  ' }, cb);
    expect(cb.mock.calls[0][0].ok).toBe(false);
  });

  it('allows a second player to join via invite code', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1');

    const joiner = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      cb
    );

    const joinRes = cb.mock.calls[0][0];
    expect(joinRes.ok).toBe(true);
    expect(joinRes.partyView.members).toHaveLength(2);
  });

  it('join cancels a previously scheduled party cleanup timer', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-1');
    const partyId = hostRes.partyView.partyId;

    hostSocket.handlers.disconnect();

    const joiner = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      cb
    );

    expect(cb.mock.calls[0][0].ok).toBe(true);

    vi.advanceTimersByTime(29 * 60 * 1000);
    joiner.handlers.leaveParty({ playerId: cb.mock.calls[0][0].playerId });

    // Crossing the original timeout must not delete the party if join cleared the old timer.
    vi.advanceTimersByTime(2 * 60 * 1000);
    expect(getParty(partyId)).toBeDefined();

    vi.advanceTimersByTime(29 * 60 * 1000);
    expect(getParty(partyId)).toBeUndefined();
    partyIds.pop();
  });

  it('rejects join when party is in-match', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1');
    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
    party.status = 'in-match';

    const joiner = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    joiner.handlers.joinParty({ inviteCode: hostRes.partyView.inviteCode, playerName: 'Late' }, cb);
    expect(cb.mock.calls[0][0]).toEqual({ ok: false, error: 'Party is already in a match' });
  });

  it('rejects duplicate name on join', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1', 'Alice');

    const joiner = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'alice' },
      cb
    );
    expect(cb.mock.calls[0][0].ok).toBe(false);
    expect(cb.mock.calls[0][0].error).toContain('Name already taken');
  });

  // ────────────────────────────────────────────────────────────────
  // resumeParty
  // ────────────────────────────────────────────────────────────────

  it('resumes a session with valid resume token', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1');

    const newSocket = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    newSocket.handlers.resumeParty(
      {
        inviteCode: hostRes.partyView.inviteCode,
        playerId: hostRes.playerId,
        resumeToken: hostRes.resumeToken,
      },
      cb
    );
    expect(cb.mock.calls[0][0].ok).toBe(true);
  });

  it('rejects resume with wrong token', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1');

    const newSocket = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    newSocket.handlers.resumeParty(
      {
        inviteCode: hostRes.partyView.inviteCode,
        playerId: hostRes.playerId,
        resumeToken: 'wrong-token',
      },
      cb
    );
    expect(cb.mock.calls[0][0]).toEqual({ ok: false, error: 'Invalid resume token' });
  });

  it('resume cancels pending party cleanup', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket, res: hostRes } = createPartyViaSocket(ctx, 'sock-1');
    const partyId = hostRes.partyView.partyId;

    // Simulate disconnect (triggers cleanup scheduling)
    socket.handlers.disconnect();

    // Resume on new socket
    const newSocket = connectSocket(ctx, 'sock-2');
    const cb = vi.fn();
    newSocket.handlers.resumeParty(
      {
        inviteCode: hostRes.partyView.inviteCode,
        playerId: hostRes.playerId,
        resumeToken: hostRes.resumeToken,
      },
      cb
    );
    expect(cb.mock.calls[0][0].ok).toBe(true);

    // Advance past cleanup timeout — party should survive
    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(getParty(partyId)).toBeDefined();
  });

  // ────────────────────────────────────────────────────────────────
  // leaveParty + host transfer
  // ────────────────────────────────────────────────────────────────

  it('transfers host when host leaves', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-1');

    // Second player joins
    const joiner = connectSocket(ctx, 'sock-2');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      joinCb
    );
    const joinRes = joinCb.mock.calls[0][0];

    // Host leaves
    hostSocket.handlers.leaveParty({ playerId: hostRes.playerId });

    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
    expect(party.hostPlayerId).toBe(joinRes.playerId);
    expect(party.members.size).toBe(1);
  });

  it('deletes party when last member leaves', () => {
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');

    socket.handlers.leaveParty({ playerId: res.playerId });
    // Remove from tracking — already gone
    partyIds.pop();

    expect(getPartyByInviteCode(res.partyView.inviteCode)).toBeUndefined();
  });

  it('ends the active match when the last connected host leaves mid-match', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
    const joiner = connectSocket(ctx, 'sock-join');
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      vi.fn()
    );
    hostSocket.handlers.selectGame({ playerId: hostRes.playerId, gameId: 'test-game' }, vi.fn());
    const launchCb = vi.fn();
    hostSocket.handlers.launchGame({ playerId: hostRes.playerId }, launchCb);
    expect(launchCb).toHaveBeenCalledWith({ ok: true });
    const matchKey = getParty(hostRes.partyView.partyId)!.activeMatch!.matchKey;

    joiner.handlers.disconnect();
    hostSocket.handlers.leaveParty({ playerId: hostRes.playerId });
    partyIds.pop();

    expect(getParty(hostRes.partyView.partyId)).toBeUndefined();
    expect(cleanupMatchMock).toHaveBeenCalledWith(matchKey);
  });

  it('schedules cleanup when leaveParty leaves only disconnected members behind', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');

    hostSocket.handlers.disconnect();

    const joiner = connectSocket(ctx, 'sock-join');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      joinCb
    );
    const joinerId = joinCb.mock.calls[0][0].playerId;

    joiner.handlers.leaveParty({ playerId: joinerId });

    const partyId = hostRes.partyView.partyId;
    expect(getParty(partyId)).toBeDefined();

    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(getParty(partyId)).toBeUndefined();
    partyIds.pop();
  });

  // ────────────────────────────────────────────────────────────────
  // disconnect: host transfer + GC scheduling
  // ────────────────────────────────────────────────────────────────

  it('transfers host to next connected member on disconnect', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-1');

    const joiner = connectSocket(ctx, 'sock-2');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      joinCb
    );
    const joinRes = joinCb.mock.calls[0][0];

    // Host disconnects
    hostSocket.handlers.disconnect();

    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
    expect(party.hostPlayerId).toBe(joinRes.playerId);
    // Original host still in members but disconnected
    expect(party.members.get(hostRes.playerId)?.connected).toBe(false);
  });

  it('gives host back to the owner when they resume after a disconnect', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-1');
    const joiner = connectSocket(ctx, 'sock-2');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      joinCb
    );
    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;

    hostSocket.handlers.disconnect();
    expect(party.hostPlayerId).toBe(joinCb.mock.calls[0][0].playerId);

    const resumed = connectSocket(ctx, 'sock-1b');
    const resumeCb = vi.fn();
    resumed.handlers.resumeParty(
      {
        inviteCode: hostRes.partyView.inviteCode,
        playerId: hostRes.playerId,
        resumeToken: hostRes.resumeToken,
      },
      resumeCb
    );

    expect(resumeCb.mock.calls[0][0].ok).toBe(true);
    expect(party.hostPlayerId).toBe(hostRes.playerId);
  });

  it('passes ownership on when the owner leaves', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-1');
    const joiner = connectSocket(ctx, 'sock-2');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      joinCb
    );
    const joinerId = joinCb.mock.calls[0][0].playerId;
    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;

    hostSocket.handlers.leaveParty({ playerId: hostRes.playerId });

    expect(party.hostPlayerId).toBe(joinerId);
    expect(party.ownerPlayerId).toBe(joinerId);
  });

  it('schedules party cleanup when all members disconnect', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');
    const partyId = res.partyView.partyId;

    socket.handlers.disconnect();

    // Not deleted immediately
    expect(getParty(partyId)).toBeDefined();

    // Deleted after timeout
    vi.advanceTimersByTime(31 * 60 * 1000);
    expect(getParty(partyId)).toBeUndefined();
    partyIds.pop();
  });

  // F7 regression: a party that goes idle (everyone disconnects) while it
  // still has an active match previously vanished with no path left to
  // ever call that game's cleanupMatch — orphaning the game module's own
  // room state for that match. It must now be cleaned up exactly like
  // every other end-of-match path (host timeout, return-to-lobby, replay,
  // admin kick/cleanup) does.
  it('calls the active match game.cleanupMatch when an idle party with a live match expires', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');
    const party = getParty(res.partyView.partyId)!;
    party.status = 'in-match';
    party.activeMatch = {
      gameId: 'test-game',
      matchKey: 'abandoned-match-key',
      namespace: '/g/test-game',
      startedAt: Date.now(),
    };

    socket.handlers.disconnect();
    expect(getParty(party.partyId)).toBeDefined();
    expect(cleanupMatchMock).not.toHaveBeenCalled();

    vi.advanceTimersByTime(31 * 60 * 1000);

    expect(cleanupMatchMock).toHaveBeenCalledWith('abandoned-match-key');
    expect(getParty(party.partyId)).toBeUndefined();
    partyIds.pop();
  });

  // ────────────────────────────────────────────────────────────────
  // selectGame + launchGame
  // ────────────────────────────────────────────────────────────────

  it('only the host can select a game', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1');

    const joiner = connectSocket(ctx, 'sock-2');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'Joiner' },
      joinCb
    );

    const selectCb = vi.fn();
    joiner.handlers.selectGame(
      { playerId: joinCb.mock.calls[0][0].playerId, gameId: 'test-game' },
      selectCb
    );
    expect(selectCb.mock.calls[0][0]).toEqual({
      ok: false,
      error: 'Only the host can select a game',
    });
  });

  it('host can select a game and launch it', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');

    // Need 2 players to meet minPlayers
    const joiner = connectSocket(ctx, 'sock-join');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
      joinCb
    );

    // Select
    const selectCb = vi.fn();
    hostSocket.handlers.selectGame({ playerId: hostRes.playerId, gameId: 'test-game' }, selectCb);
    expect(selectCb.mock.calls[0][0]).toEqual({ ok: true });

    // Launch
    const launchCb = vi.fn();
    hostSocket.handlers.launchGame({ playerId: hostRes.playerId }, launchCb);
    expect(launchCb.mock.calls[0][0]).toEqual({ ok: true });

    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
    expect(party.status).toBe('in-match');
    expect(party.activeMatch).toBeTruthy();
    expect(party.activeMatch?.gameId).toBe('test-game');
  });

  it('rejects launch with insufficient players', () => {
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');

    const selectCb = vi.fn();
    socket.handlers.selectGame({ playerId: res.playerId, gameId: 'test-game' }, selectCb);

    // Only 1 player, minPlayers is 2
    const launchCb = vi.fn();
    socket.handlers.launchGame({ playerId: res.playerId }, launchCb);
    expect(launchCb.mock.calls[0][0].ok).toBe(false);
    expect(launchCb.mock.calls[0][0].error).toContain('at least');
  });

  it('rejects unknown game on selectGame', () => {
    const ctx = setup();
    const { socket, res } = createPartyViaSocket(ctx, 'sock-1');

    const cb = vi.fn();
    socket.handlers.selectGame({ playerId: res.playerId, gameId: 'nonexistent' }, cb);
    expect(cb.mock.calls[0][0]).toEqual({ ok: false, error: 'Unknown game' });
  });

  // ────────────────────────────────────────────────────────────────
  // ackReturnedToLobby — socket validation
  // ────────────────────────────────────────────────────────────────

  it('rejects ackReturnedToLobby from a socket that does not own the playerId', () => {
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');

    const joiner = connectSocket(ctx, 'sock-join');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
      joinCb
    );
    const joinerId = joinCb.mock.calls[0][0].playerId;

    // Put party in returning state
    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
    party.status = 'returning';
    party.returnAcks = new Set();

    // Host tries to ACK the joiner's playerId — should be silently rejected
    hostSocket.handlers.ackReturnedToLobby({ playerId: joinerId });

    expect(party.returnAcks.has(joinerId)).toBe(false);
  });

  it('accepts ackReturnedToLobby from the correct socket', () => {
    const ctx = setup();
    const { res: hostRes } = createPartyViaSocket(ctx, 'sock-host');

    const joiner = connectSocket(ctx, 'sock-join');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
      joinCb
    );
    const joinerId = joinCb.mock.calls[0][0].playerId;

    const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
    party.status = 'returning';
    party.returnAcks = new Set();

    // Joiner ACKs for themselves — should work
    joiner.handlers.ackReturnedToLobby({ playerId: joinerId });
    expect(party.returnAcks.has(joinerId)).toBe(true);
  });

  it.each(['disconnect', 'leaveParty'])(
    'finishes the return once the last missing player is gone: %s',
    (event) => {
      const ctx = setup();
      const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      const joiner = connectSocket(ctx, 'sock-join');
      const joinCb = vi.fn();
      joiner.handlers.joinParty(
        { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
        joinCb
      );
      const joinerId = joinCb.mock.calls[0][0].playerId;
      const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
      party.status = 'returning';
      party.returnAcks = new Set();

      hostSocket.handlers.ackReturnedToLobby({ playerId: hostRes.playerId });
      expect(party.status).toBe('returning');
      if (event === 'disconnect') joiner.handlers.disconnect('transport close');
      else joiner.handlers.leaveParty({ playerId: joinerId });
      expect(party.status).toBe('lobby');
    }
  );

  it('does not let an earlier return timeout finish a later return early', () => {
    vi.useFakeTimers();
    const ctx = setup();
    const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
    const joiner = connectSocket(ctx, 'sock-join');
    const joinCb = vi.fn();
    joiner.handlers.joinParty(
      { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
      joinCb
    );
    const joinerId = joinCb.mock.calls[0][0].playerId;
    const party = getParty(hostRes.partyView.partyId)!;
    hostSocket.handlers.selectGame({ playerId: hostRes.playerId, gameId: 'test-game' }, vi.fn());

    const launchAndReturn = () => {
      hostSocket.handlers.launchGame({ playerId: hostRes.playerId }, vi.fn());
      hostSocket.handlers.returnToLobby({ playerId: hostRes.playerId }, vi.fn());
      expect(party.status).toBe('returning');
    };

    launchAndReturn();
    hostSocket.handlers.ackReturnedToLobby({ playerId: hostRes.playerId });
    joiner.handlers.ackReturnedToLobby({ playerId: joinerId });
    expect(party.status).toBe('lobby');

    vi.advanceTimersByTime(6_000);
    launchAndReturn();

    // The first return's 10 s timer fires now; the second return must stay open.
    vi.advanceTimersByTime(5_000);
    expect(party.status).toBe('returning');

    vi.advanceTimersByTime(5_000);
    expect(party.status).toBe('lobby');
  });

  it('limits joinParty per client IP even across fresh sockets', () => {
    const ctx = setup();
    const responses: Array<{ ok: boolean; error?: string }> = [];
    for (let i = 0; i < 61; i += 1) {
      const socket = connectSocket(ctx, `sock-guess-${i}`) as ReturnType<typeof createSocket> & {
        handshake: unknown;
      };
      socket.handshake = { headers: {}, address: '203.0.113.7' };
      const cb = vi.fn();
      socket.handlers.joinParty({ inviteCode: 'ZZZZZZ', playerName: `Guess${i}` }, cb);
      responses.push(cb.mock.calls[0][0]);
    }

    expect(responses.slice(0, 60).every((r) => r.error === 'Party not found')).toBe(true);
    expect(responses[60]).toEqual({ ok: false, error: 'Too many requests' });
  });

  // ────────────────────────────────────────────────────────────────
  // Public lobby discovery
  // ────────────────────────────────────────────────────────────────
  describe('public lobbies', () => {
    it('subscribe joins the watcher room and pushes an initial snapshot', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-sub');
      socket.handlers.subscribeJoinableParties();
      expect(socket.join).toHaveBeenCalledWith(PUBLIC_LOBBIES_ROOM);
      expect(socket.emit).toHaveBeenCalledWith('joinablePartiesUpdate', expect.any(Array));
    });

    it('unsubscribe leaves the watcher room', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-unsub');
      socket.handlers.unsubscribeJoinableParties();
      expect(socket.leave).toHaveBeenCalledWith(PUBLIC_LOBBIES_ROOM);
    });

    it('list returns the current snapshot via callback', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-list');
      const cb = vi.fn();
      socket.handlers.listJoinableParties(cb);
      expect(cb.mock.calls[0][0].ok).toBe(true);
      expect(Array.isArray(cb.mock.calls[0][0].parties)).toBe(true);
    });

    it('list is rate-limited after repeated calls within 3s', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-rl');
      const cb1 = vi.fn();
      socket.handlers.listJoinableParties(cb1);
      expect(cb1.mock.calls[0][0].ok).toBe(true);
      const cb2 = vi.fn();
      socket.handlers.listJoinableParties(cb2);
      expect(cb2.mock.calls[0][0]).toEqual({ ok: false, error: 'rate_limited' });
    });

    it('non-host cannot toggle public listing', () => {
      const ctx = setup();
      const { res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      const joiner = connectSocket(ctx, 'sock-join');
      const joinCb = vi.fn();
      joiner.handlers.joinParty(
        { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
        joinCb
      );
      const joinerId = joinCb.mock.calls[0][0].playerId;
      const cb = vi.fn();
      joiner.handlers.setPartyPublic({ playerId: joinerId, isPublic: true }, cb);
      expect(cb.mock.calls[0][0].ok).toBe(false);
      expect(cb.mock.calls[0][0].error).toContain('host');
    });

    it('host toggle broadcasts partyUpdate and joinablePartiesUpdate', () => {
      const ctx = setup();
      const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      const partyId = hostRes.partyView.partyId;
      const cb = vi.fn();
      hostSocket.handlers.setPartyPublic({ playerId: hostRes.playerId, isPublic: true }, cb);
      expect(cb.mock.calls[0][0]).toEqual({ ok: true, isPublic: true });
      expect(ctx.namespace.toMocks.get(partyId)!.emit).toHaveBeenCalledWith(
        'partyUpdate',
        expect.objectContaining({ isPublic: true })
      );
      expect(watchersEmit(ctx)).toHaveBeenCalledWith(
        'joinablePartiesUpdate',
        expect.arrayContaining([
          expect.objectContaining({ inviteCode: hostRes.partyView.inviteCode }),
        ])
      );
      const snap = getJoinablePublicPartiesSnapshot();
      expect(snap.find((p) => p.inviteCode === hostRes.partyView.inviteCode)).toBeDefined();
    });

    it('join updates the public snapshot and broadcasts to watchers', () => {
      const ctx = setup();
      const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      hostSocket.handlers.setPartyPublic({ playerId: hostRes.playerId, isPublic: true }, vi.fn());
      watchersEmit(ctx).mockClear();
      const joiner = connectSocket(ctx, 'sock-join');
      joiner.handlers.joinParty(
        { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
        vi.fn()
      );
      const entry = getJoinablePublicPartiesSnapshot().find(
        (p) => p.inviteCode === hostRes.partyView.inviteCode
      );
      expect(entry?.connectedPlayers).toBe(2);
      expect(watchersEmit(ctx)).toHaveBeenCalledWith('joinablePartiesUpdate', expect.any(Array));
    });

    it('launch removes the party from the public snapshot', () => {
      const ctx = setup();
      const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      const party = getPartyByInviteCode(hostRes.partyView.inviteCode)!;
      party.selectedGameId = 'test-game';
      // test-game requires minPlayers=2; add a joiner so launch can succeed.
      const joiner = connectSocket(ctx, 'sock-join');
      joiner.handlers.joinParty(
        { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
        vi.fn()
      );
      hostSocket.handlers.setPartyPublic({ playerId: hostRes.playerId, isPublic: true }, vi.fn());
      const launchCb = vi.fn();
      hostSocket.handlers.launchGame({ playerId: hostRes.playerId }, launchCb);
      expect(launchCb.mock.calls[0][0].ok).toBe(true);
      const snap = getJoinablePublicPartiesSnapshot();
      expect(snap.find((p) => p.inviteCode === hostRes.partyView.inviteCode)).toBeUndefined();
    });

    it('leave broadcasts an updated snapshot when the party survives', () => {
      const ctx = setup();
      const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      const joiner = connectSocket(ctx, 'sock-join');
      const joinCb = vi.fn();
      joiner.handlers.joinParty(
        { inviteCode: hostRes.partyView.inviteCode, playerName: 'P2' },
        joinCb
      );
      const joinerId = joinCb.mock.calls[0][0].playerId;
      hostSocket.handlers.setPartyPublic({ playerId: hostRes.playerId, isPublic: true }, vi.fn());
      watchersEmit(ctx).mockClear();
      joiner.handlers.leaveParty({ playerId: joinerId });
      const entry = getJoinablePublicPartiesSnapshot().find(
        (p) => p.inviteCode === hostRes.partyView.inviteCode
      );
      expect(entry?.connectedPlayers).toBe(1);
      expect(watchersEmit(ctx)).toHaveBeenCalledWith('joinablePartiesUpdate', expect.any(Array));
    });

    it('disconnect drops the party from the public snapshot when no one is connected', () => {
      const ctx = setup();
      const { socket: hostSocket, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      hostSocket.handlers.setPartyPublic({ playerId: hostRes.playerId, isPublic: true }, vi.fn());
      hostSocket.handlers.disconnect();
      const snap = getJoinablePublicPartiesSnapshot();
      expect(snap.find((p) => p.inviteCode === hostRes.partyView.inviteCode)).toBeUndefined();
      // Party is scheduled for cleanup, not deleted; clear it in afterEach via partyIds.
      clearPartyCleanup(hostRes.partyView.partyId);
    });
  });

  // ────────────────────────────────────────────────────────────────
  // Malformed-payload safety (F1 regression coverage)
  //
  // Every field read from a client payload must be type-checked before a
  // string method is called on it. A client can send any JSON value for
  // any field regardless of the compile-time event types, and a socket
  // handler that throws synchronously crashes the whole server process
  // (see apps/platform/server/logging/logger.ts's uncaughtException
  // handler) — so these must reject cleanly, never throw.
  // ────────────────────────────────────────────────────────────────

  describe('malformed payload safety', () => {
    it('createParty rejects a non-string playerName instead of throwing', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-1');
      const cb = vi.fn();
      expect(() => socket.handlers.createParty({ playerName: 12345 }, cb)).not.toThrow();
      expect(cb.mock.calls[0][0]).toEqual({ ok: false, error: 'Invalid player name' });
    });

    it('joinParty rejects non-string playerName/inviteCode instead of throwing', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-1');
      const cb = vi.fn();
      expect(() =>
        socket.handlers.joinParty({ playerName: { nested: true }, inviteCode: 999 }, cb)
      ).not.toThrow();
      expect(cb.mock.calls[0][0].ok).toBe(false);
    });

    it('resumeParty rejects non-string fields instead of throwing', () => {
      const ctx = setup();
      const socket = connectSocket(ctx, 'sock-1');
      const cb = vi.fn();
      expect(() =>
        socket.handlers.resumeParty({ inviteCode: [], playerId: null, resumeToken: 42 }, cb)
      ).not.toThrow();
      expect(cb.mock.calls[0][0]).toEqual({ ok: false, error: 'Party not found' });
    });

    it('a handler throwing internally responds with a sanitized error instead of crashing', () => {
      const ctx = setup();
      const { res: hostRes } = createPartyViaSocket(ctx, 'sock-1');
      const joiner = connectSocket(ctx, 'sock-2');
      const cb = vi.fn();
      // getPartyByInviteCode is real here; force an internal throw downstream
      // by corrupting a party's members Map so party.members.set throws.
      const party = getParty(hostRes.partyView.partyId)!;
      const originalSet = party.members.set.bind(party.members);
      party.members.set = () => {
        throw new Error('simulated internal failure');
      };
      try {
        expect(() =>
          joiner.handlers.joinParty(
            { playerName: 'P2', inviteCode: hostRes.partyView.inviteCode },
            cb
          )
        ).not.toThrow();
      } finally {
        party.members.set = originalSet;
      }
      expect(cb.mock.calls[0][0]).toEqual({ ok: false, error: 'Internal error' });
    });
  });

  describe('kickMember and wantReplay', () => {
    function hostAndGuest() {
      const ctx = setup();
      const { socket: host, res: hostRes } = createPartyViaSocket(ctx, 'sock-host');
      const guest = connectSocket(ctx, 'sock-guest');
      const joinCb = vi.fn();
      guest.handlers.joinParty(
        { playerName: 'Guest', inviteCode: hostRes.partyView.inviteCode },
        joinCb
      );
      const party = getParty(hostRes.partyView.partyId)!;
      return { ctx, host, hostRes, guest, guestRes: joinCb.mock.calls[0][0], party };
    }

    function call(socket: ReturnType<typeof createSocket>, event: string, data: unknown) {
      const cb = vi.fn();
      socket.handlers[event](data, cb);
      expect(cb).toHaveBeenCalledOnce();
      return cb.mock.calls[0][0];
    }

    it('removes a guest, tells them and invalidates their token', () => {
      const { ctx, host, guest, guestRes, party } = hostAndGuest();
      expect(call(host, 'kickMember', { targetPlayerId: guestRes.playerId })).toEqual({ ok: true });
      expect(party.members.has(guestRes.playerId)).toBe(false);
      expect(getPartyBySocket('sock-guest')).toBeUndefined();
      expect(guest.leave).toHaveBeenCalledWith(party.partyId);
      expect(guest.emit).toHaveBeenCalledWith('partyKicked', {
        reason: 'You were removed from the party.',
      });
      const update = ctx.namespace.toMocks
        .get(party.partyId)!
        .emit.mock.calls.filter(([event]) => event === 'partyUpdate')
        .at(-1)![1];
      expect(update.members).toHaveLength(1);
      expect(
        call(guest, 'resumeParty', {
          inviteCode: party.inviteCode,
          playerId: guestRes.playerId,
          resumeToken: guestRes.resumeToken,
        }).ok
      ).toBe(false);
    });

    it('removes a disconnected guest', () => {
      const { host, guest, guestRes, party } = hostAndGuest();
      guest.handlers.disconnect();
      expect(call(host, 'kickMember', { targetPlayerId: guestRes.playerId }).ok).toBe(true);
      expect(party.members.size).toBe(1);
    });

    it('rejects guests, self-removal, bad payloads and running matches', () => {
      const { host, hostRes, guest, guestRes, party } = hostAndGuest();
      expect(call(guest, 'kickMember', { targetPlayerId: hostRes.playerId }).error).toBe(
        'Only the host can remove players'
      );
      expect(call(host, 'kickMember', { targetPlayerId: hostRes.playerId }).error).toBe(
        'You cannot remove yourself'
      );
      for (const bad of [undefined, null, {}, { targetPlayerId: 5 }]) {
        expect(call(host, 'kickMember', bad).error).toBe('Invalid request');
      }
      call(host, 'selectGame', { playerId: hostRes.playerId, gameId: 'test-game' });
      call(host, 'launchGame', { playerId: hostRes.playerId });
      expect(call(host, 'kickMember', { targetPlayerId: guestRes.playerId }).error).toBe(
        'Party is not in lobby'
      );
      expect(party.members.size).toBe(2);
    });

    it('collects each replay wish once and drops them with the new match', () => {
      const { host, hostRes, guest, guestRes, party } = hostAndGuest();
      expect(call(guest, 'wantReplay', {}).error).toBe('No active match to replay');
      call(host, 'selectGame', { playerId: hostRes.playerId, gameId: 'test-game' });
      call(host, 'launchGame', { playerId: hostRes.playerId });
      expect(call(guest, 'wantReplay', {})).toEqual({ ok: true });
      expect(call(guest, 'wantReplay', undefined)).toEqual({ ok: true });
      expect(party.activeMatch?.replayWishes).toEqual([guestRes.playerId]);
      expect(call(host, 'replayGame', { playerId: hostRes.playerId }).ok).toBe(true);
      expect(party.activeMatch?.replayWishes).toBeUndefined();
    });
  });
});
