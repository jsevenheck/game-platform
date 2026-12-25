import type { Server } from 'socket.io';
import { createParty, getPartyByActiveMatch } from '../../server/party/partyStore';

type Handler = (...args: any[]) => void;
export type Register = (io: Server) => void;

let socketCounter = 0;
let matchCounter = 0;

/**
 * Seats `playerIds` (the first one is the host) in a running match of a game,
 * through the real handlers and the real party authorization, but without a network.
 */
export function startMatch(gameId: string, register: Register, playerIds: string[]) {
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
