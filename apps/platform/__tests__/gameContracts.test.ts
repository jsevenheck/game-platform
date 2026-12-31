import type { Server } from 'socket.io';
import { clearAllParties } from '../server/party/partyStore';
import { gameRegistry } from '../server/registry';
import { startMatch } from './helpers/gameMatch';

/**
 * Rules every game server has to follow, checked for each game in the registry.
 * A new game is covered as soon as it is registered.
 */

// `submitWord` may accept one of the odd values below; keep it out of the word files.
vi.hoisted(() => {
  process.env.IMPOSTER_PERSIST_WORDS = 'false';
  // Rejected payloads are logged as errors, thousands of them here.
  process.env.LOG_LEVEL = 'fatal';
});

const PLAYERS = ['a', 'b', 'c', 'd', 'e'];

/** One lobby setting per game that only the host may change. Scout has none. */
const HOST_SETTINGS: Record<string, [event: string, payload: Record<string, unknown>] | null> = {
  blackout: ['updateMaxRounds', { delta: 1 }],
  imposter: [
    'configureLobby',
    { infiltratorCount: 1, discussionDurationMs: 60_000, targetScore: 3 },
  ],
  'secret-signals': ['setTeamCount', { teamCount: 3 }],
  flip7: ['setTargetScore', { targetScore: 150 }],
  scout: null,
  estimate: ['setTotalRounds', { totalRounds: 3 }],
  kritzelagent: ['setTotalRounds', { totalRounds: 3 }],
  'herd-mentality': ['updateSettings', { totalRounds: 3, targetCows: 5 }],
  'bluff-quiz': ['updateSettings', { totalRounds: 3 }],
  krakelpost: ['updateSettings', { chainLength: 4, drawSeconds: 60 }],
  fingerzeig: ['updateSettings', { totalRounds: 3 }],
  peilung: ['updateSettings', { mode: 'versus', passes: 1 }],
  wortsperre: ['updateSettings', { rounds: 1, turnSeconds: 30 }],
  pinselblitz: ['updateSettings', { passes: 1, drawSeconds: 60 }],
  tierlist: ['updateSettings', { totalRounds: 3 }],
  zeitstrahl: ['updateSettings', { totalRounds: 6, answerSeconds: 30 }],
};

type Match = ReturnType<typeof startMatch>;

function seat(gameId: string): Match {
  const game = gameRegistry.get(gameId)!;
  return startMatch(
    gameId,
    (io: Server) => game.registerServer(io, `/g/${gameId}`),
    PLAYERS.slice(0, game.definition.maxPlayers)
  );
}

function prepareStart(gameId: string, match: Match) {
  if (gameId !== 'secret-signals') return;
  const seats = [
    ['a', 'red', 'director'],
    ['b', 'red', 'agent'],
    ['c', 'blue', 'director'],
    ['d', 'blue', 'agent'],
    ['e', 'blue', 'agent'],
  ] as const;
  for (const [playerId, team, role] of seats) {
    expect(match.act(playerId, 'assignTeam', { team })).toEqual({ ok: true });
    expect(match.act(playerId, 'assignRole', { role })).toEqual({ ok: true });
  }
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  clearAllParties();
  vi.clearAllTimers();
  vi.useRealTimers();
});

it('names a host setting for every registered game', () => {
  expect(Object.keys(HOST_SETTINGS).sort()).toEqual([...gameRegistry.keys()].sort());
});

describe.each([...gameRegistry.keys()])('%s', (gameId) => {
  /** Runs `event` as someone who claims to be the host; reports whether anything happened. */
  function attempt(match: Match, socket: any, event: string, payload: Record<string, unknown>) {
    const before = match.emissions.length;
    let response: any;
    socket.handlers[event]({ ...payload, roomCode: match.roomCode, playerId: 'a' }, (res: any) => {
      response = res;
    });
    return { accepted: response?.ok === true, broadcasts: match.emissions.length - before };
  }

  it('lets only the host change settings and start, whatever player id a client sends', () => {
    const match = seat(gameId);
    prepareStart(gameId, match);
    const setting = HOST_SETTINGS[gameId];
    // Starting comes first for Secret Signals: a new team count clears the seats.
    const actions = [['startGame', {}] as const, ...(setting ? [setting] : [])];

    for (const [event, payload] of actions) {
      for (const socket of [match.bound.b, match.openSocket()]) {
        expect(attempt(match, socket, event, payload)).toEqual({ accepted: false, broadcasts: 0 });
      }
    }

    // The same requests work for the host, so they were not refused for another reason.
    if (setting && gameId !== 'secret-signals') {
      expect(attempt(match, match.bound.a, ...setting).broadcasts).toBeGreaterThan(0);
    }
    expect(attempt(match, match.bound.a, 'startGame', {})).toMatchObject({ accepted: true });
  });

  it.each(['lobby', 'running match'])('survives malformed payloads in a %s', (stage) => {
    const match = seat(gameId);
    if (stage === 'running match') {
      prepareStart(gameId, match);
      expect(match.act('a', 'startGame')).toMatchObject({ ok: true });
    }

    const notAnObject = [undefined, null, 0, 'text', [], {}, { roomCode: '__proto__' }];
    const oddValues = [undefined, null, NaN, Infinity, -1, 1.5, '__proto__', 'x'.repeat(500), {}];
    const events = Object.keys(match.bound.a.handlers).filter(
      // Leaving is valid with any payload and would empty the room.
      (event) => event !== 'disconnect' && event !== 'leaveRoom'
    );
    expect(events).toContain('startGame');

    for (const event of events) {
      for (const playerId of ['a', 'b']) {
        const handler = match.bound[playerId].handlers[event];
        for (const payload of notAnObject) {
          // Fresh rate-limit window, so every payload reaches the handler itself.
          vi.setSystemTime(Date.now() + 11_000);
          const ack = vi.fn();
          expect(() => handler(payload, ack), `${event}(${String(payload)})`).not.toThrow();
          for (const [response] of ack.mock.calls) expect(response).toMatchObject({ ok: false });
          expect(() => handler(payload), `${event} without callback`).not.toThrow();
          expect(() => handler(payload, 'no function'), `${event} bad callback`).not.toThrow();
        }
        for (const value of oddValues) {
          vi.setSystemTime(Date.now() + 11_000);
          // Answers every field the handler asks for with the odd value.
          const payload = new Proxy({ roomCode: match.roomCode, playerId } as object, {
            get: (target, key) => (key in target ? Reflect.get(target, key) : value),
          });
          expect(() => handler(payload, vi.fn()), `${event} with ${String(value)}`).not.toThrow();
        }
      }
    }
  });
});
