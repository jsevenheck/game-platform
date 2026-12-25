import type { Logger } from 'pino';
import type { Server, Socket } from 'socket.io';
import { nanoid } from 'nanoid';
import {
  createParty,
  getPartyByInviteCode,
  getPartyBySocket,
  partyToView,
  registerSocket,
  unregisterSocket,
  deleteParty,
  schedulePartyCleanup,
  clearPartyCleanup,
  scheduleMatchTimeout,
  clearMatchTimeout,
  setPartyPublic,
  connectedMemberCount,
} from './partyStore';
import {
  broadcastJoinableParties,
  getJoinablePublicPartiesSnapshot,
  PUBLIC_LOBBIES_ROOM,
  type JoinablePartyView,
} from './publicLobbies';
import {
  checkFixedWindowRateLimit,
  pruneExpiredRateLimitEntries,
  type RateLimitRecord,
} from '../observability/rateLimit';
import { normalizeMatchLocale, type PartySession } from './types';
import { createComponentLogger, readLoggingConfig, toLoggableError } from '../logging/logger';
import { attachSocketEventDebugLogging, createSocketLogger } from '../logging/socketLogger';
import { startSocketHandlerInstrumentation } from '../observability/socketHandlerMetrics';
import {
  recordNamespaceConnection,
  recordNamespaceDisconnect,
} from '../observability/socketNamespaceMetrics';
import { incrementPartyLifecycle } from '../metrics/metrics';
import { getGame } from '../registry/index';
import { readString } from './gameAuth';
import { resolveClientIp } from '../observability/clientIp';

interface PartyClientToServerEvents {
  createParty: (
    data: { playerName: string },
    cb: (
      res:
        | {
            ok: true;
            partyView: ReturnType<typeof partyToView>;
            playerId: string;
            resumeToken: string;
          }
        | { ok: false; error: string }
    ) => void
  ) => void;
  joinParty: (
    data: { inviteCode: string; playerName: string },
    cb: (
      res:
        | {
            ok: true;
            partyView: ReturnType<typeof partyToView>;
            playerId: string;
            resumeToken: string;
          }
        | { ok: false; error: string }
    ) => void
  ) => void;
  resumeParty: (
    data: { inviteCode: string; playerId: string; resumeToken: string },
    cb: (
      res: { ok: true; partyView: ReturnType<typeof partyToView> } | { ok: false; error: string }
    ) => void
  ) => void;
  leaveParty: (data: { playerId: string }) => void;
  selectGame: (
    data: { playerId: string; gameId: string },
    cb: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  launchGame: (
    data: { playerId: string; locale?: string },
    cb: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  replayGame: (
    data: { playerId: string; locale?: string },
    cb: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  returnToLobby: (
    data: { playerId: string },
    cb: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  ackReturnedToLobby: (data: { playerId: string }) => void;
  wantReplay: (
    data: Record<string, never>,
    cb: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  kickMember: (
    data: { targetPlayerId: string },
    cb: (res: { ok: true } | { ok: false; error: string }) => void
  ) => void;
  listJoinableParties: (cb: (res: JoinableListResponse) => void) => void;
  subscribeJoinableParties: () => void;
  unsubscribeJoinableParties: () => void;
  setPartyPublic: (
    data: { playerId: string; isPublic: boolean },
    cb: (res: SetPartyPublicResponse) => void
  ) => void;
}

type JoinableListResponse =
  { ok: true; parties: JoinablePartyView[] } | { ok: false; error: string };

type SetPartyPublicResponse = { ok: true; isPublic: boolean } | { ok: false; error: string };

interface PartyServerToClientEvents {
  partyUpdate: (partyView: ReturnType<typeof partyToView>) => void;
  partyKicked: (data: { reason: string }) => void;
  joinablePartiesUpdate: (parties: JoinablePartyView[]) => void;
}

type PartySocket = Socket<PartyClientToServerEvents, PartyServerToClientEvents>;

const idleCleanupLogger = createComponentLogger('party', { namespace: '/party' });

/**
 * `onExpire` callback for {@link schedulePartyCleanup}: if the idle party
 * being deleted still has an active match, end it the same way every other
 * teardown path does — via the game module's own `cleanupMatch` — instead
 * of silently deleting the party record and orphaning the game's room
 * state for that match indefinitely.
 */
function cleanupActiveMatchOnPartyExpire(party: PartySession): void {
  if (!party.activeMatch) return;
  const { gameId, matchKey } = party.activeMatch;
  const game = getGame(gameId);
  if (!game) return;
  try {
    game.cleanupMatch(matchKey);
  } catch (err) {
    idleCleanupLogger.warn(
      { partyId: party.partyId, gameId, matchKey, err: toLoggableError(err) },
      'cleanupMatch failed while expiring idle party'
    );
  }
}

function broadcastParty(io: Server, party: PartySession): void {
  io.of('/party').to(party.partyId).emit('partyUpdate', partyToView(party));
}

/** Broadcast the public lobby snapshot, then the party update (when given). */
function broadcastPartyAndLobbies(io: Server, party?: PartySession): void {
  if (party) broadcastParty(io, party);
  broadcastJoinableParties(io);
}

// Rate limiter for the manual `listJoinableParties` refresh (subscribe is not limited).
const joinableListRateLimit = new Map<string, RateLimitRecord>();
const JOINABLE_LIST_RATE_LIMIT_WINDOW_MS = 3000;
const JOINABLE_LIST_RATE_LIMIT_MAX = 1;
const joinableListPruneInterval = setInterval(
  () => pruneExpiredRateLimitEntries(joinableListRateLimit),
  60_000
);
joinableListPruneInterval.unref?.();

// Rate limiter for party creation and joining (per socket id).
// Prevents party-spam and invite-code brute-force attacks.
const partyActionRateLimit = new Map<string, RateLimitRecord>();
const PARTY_ACTION_RATE_LIMIT_WINDOW_MS = 10_000;
const PARTY_ACTION_RATE_LIMIT_MAX = 5;
const partyActionPruneInterval = setInterval(
  () => pruneExpiredRateLimitEntries(partyActionRateLimit),
  60_000
);
partyActionPruneInterval.unref?.();

// Per-IP ceiling for the invite-code-guessing actions (joinParty/resumeParty).
// The per-socket limit alone can be sidestepped by opening new sockets (the
// engine allows 20 connections per IP per 10 s). Generous enough for a whole
// party on one NAT'd network joining and reconnecting at once.
const partyJoinIpRateLimit = new Map<string, RateLimitRecord>();
const PARTY_JOIN_IP_RATE_LIMIT_WINDOW_MS = 60_000;
const PARTY_JOIN_IP_RATE_LIMIT_MAX = 60;
const PARTY_JOIN_IP_RATE_LIMIT_ENABLED = process.env.E2E_TESTS !== '1';
const partyJoinIpPruneInterval = setInterval(
  () => pruneExpiredRateLimitEntries(partyJoinIpRateLimit),
  60_000
);
partyJoinIpPruneInterval.unref?.();

function allowPartyJoinFromIp(socket: PartySocket): boolean {
  if (!PARTY_JOIN_IP_RATE_LIMIT_ENABLED) return true;
  const ip = resolveClientIp(
    socket.handshake?.headers?.['x-forwarded-for'],
    socket.handshake?.address
  );
  return checkFixedWindowRateLimit(partyJoinIpRateLimit, ip, {
    windowMs: PARTY_JOIN_IP_RATE_LIMIT_WINDOW_MS,
    max: PARTY_JOIN_IP_RATE_LIMIT_MAX,
  });
}

/** Reset the party-action rate limiters. Intended for test cleanup only. */
export function resetPartyActionRateLimit(): void {
  partyActionRateLimit.clear();
  partyJoinIpRateLimit.clear();
}

export function registerPartyHandlers(io: Server): void {
  const nsp = io.of('/party');
  const partyLogger = createComponentLogger('party', { namespace: '/party' });
  const socketEventDebugEnabled = readLoggingConfig().socketEvents;

  function triggerMatchTimeout(party: PartySession): void {
    if (party.status !== 'in-match' || !party.activeMatch) return;

    const matchToClean = party.activeMatch;
    party.activeMatch = null;
    party.status = 'returning';
    party.returnAcks = new Set();

    broadcastParty(io, party);

    const game = getGame(matchToClean.gameId);
    partyLogger.warn(
      {
        partyId: party.partyId,
        inviteCode: party.inviteCode,
        gameId: matchToClean.gameId,
        matchKey: matchToClean.matchKey,
      },
      'match timed out; returning party to lobby'
    );
    scheduleReturnCleanup(io, party, matchToClean.matchKey, game?.cleanupMatch, partyLogger);
  }

  nsp.on('connection', (socket: PartySocket) => {
    const socketLogger = createSocketLogger(partyLogger, socket);

    attachSocketEventDebugLogging(socket, socketLogger, socketEventDebugEnabled);
    socketLogger.debug('party client connected');
    recordNamespaceConnection({ namespace: '/party' }, nsp);

    socket.on('createParty', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'createParty');
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (
          !checkFixedWindowRateLimit(partyActionRateLimit, socket.id, {
            windowMs: PARTY_ACTION_RATE_LIMIT_WINDOW_MS,
            max: PARTY_ACTION_RATE_LIMIT_MAX,
          })
        ) {
          incrementPartyLifecycle({
            event: 'createParty',
            result: 'rejected',
            reason: 'rate_limited',
          });
          return respond({ ok: false, error: 'Too many requests' });
        }

        const name = readString(data?.playerName)?.trim();
        if (!name || name.length > 20) {
          incrementPartyLifecycle({
            event: 'createParty',
            result: 'rejected',
            reason: 'invalid_name',
          });
          return respond({ ok: false, error: 'Invalid player name' });
        }

        if (getPartyBySocket(socket.id)) {
          return respond({ ok: false, error: 'Already in a party' });
        }

        const playerId = nanoid(8);
        const { party, hostResumeToken } = createParty(playerId, name, socket.id);
        socket.join(party.partyId);

        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            playerId,
            playerName: name,
          },
          'party created'
        );

        respond({
          ok: true,
          partyView: partyToView(party),
          playerId,
          resumeToken: hostResumeToken,
        });
        incrementPartyLifecycle({ event: 'createParty', result: 'ok' });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'createParty failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('joinParty', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'joinParty');
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (
          !checkFixedWindowRateLimit(partyActionRateLimit, socket.id, {
            windowMs: PARTY_ACTION_RATE_LIMIT_WINDOW_MS,
            max: PARTY_ACTION_RATE_LIMIT_MAX,
          })
        ) {
          incrementPartyLifecycle({
            event: 'joinParty',
            result: 'rejected',
            reason: 'rate_limited',
          });
          return respond({ ok: false, error: 'Too many requests' });
        }
        if (!allowPartyJoinFromIp(socket)) {
          incrementPartyLifecycle({
            event: 'joinParty',
            result: 'rejected',
            reason: 'rate_limited',
          });
          return respond({ ok: false, error: 'Too many requests' });
        }

        const name = readString(data?.playerName)?.trim();
        const inviteCode = readString(data?.inviteCode)?.trim().toUpperCase();
        if (!name || name.length > 20) {
          incrementPartyLifecycle({
            event: 'joinParty',
            result: 'rejected',
            reason: 'invalid_name',
          });
          return respond({ ok: false, error: 'Invalid player name' });
        }
        if (!inviteCode) {
          incrementPartyLifecycle({
            event: 'joinParty',
            result: 'rejected',
            reason: 'party_not_found',
          });
          return respond({ ok: false, error: 'Party not found' });
        }

        const party = getPartyByInviteCode(inviteCode);
        if (!party) {
          socketLogger.warn({ inviteCode }, 'joinParty rejected: party not found');
          incrementPartyLifecycle({
            event: 'joinParty',
            result: 'rejected',
            reason: 'party_not_found',
          });
          return respond({ ok: false, error: 'Party not found' });
        }
        if (party.status !== 'lobby') {
          incrementPartyLifecycle({
            event: 'joinParty',
            result: 'rejected',
            reason: 'party_not_lobby',
          });
          return respond({ ok: false, error: 'Party is already in a match' });
        }

        const nameExists = Array.from(party.members.values()).some(
          (m) => m.name.toLowerCase() === name.toLowerCase()
        );
        if (nameExists) {
          incrementPartyLifecycle({ event: 'joinParty', result: 'rejected', reason: 'name_taken' });
          return respond({ ok: false, error: 'Name already taken' });
        }

        if (getPartyBySocket(socket.id)) {
          return respond({ ok: false, error: 'Already in a party' });
        }

        const playerId = nanoid(8);
        const memberResumeToken = nanoid(24);
        party.members.set(playerId, {
          playerId,
          name,
          connected: true,
          socketId: socket.id,
          resumeToken: memberResumeToken,
        });

        registerSocket(socket.id, party.partyId);
        clearPartyCleanup(party.partyId);
        socket.join(party.partyId);
        broadcastPartyAndLobbies(io, party);

        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            playerId,
            playerName: name,
            memberCount: party.members.size,
          },
          'player joined party'
        );

        respond({
          ok: true,
          partyView: partyToView(party),
          playerId,
          resumeToken: memberResumeToken,
        });
        incrementPartyLifecycle({ event: 'joinParty', result: 'ok' });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'joinParty failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('resumeParty', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'resumeParty');
      const respond = instrumentation.wrapCallback(cb);
      try {
        // Same limiter as createParty/joinParty: resumeParty also accepts an
        // invite code, so it needs the same anti-brute-force ceiling.
        if (
          !checkFixedWindowRateLimit(partyActionRateLimit, socket.id, {
            windowMs: PARTY_ACTION_RATE_LIMIT_WINDOW_MS,
            max: PARTY_ACTION_RATE_LIMIT_MAX,
          })
        ) {
          incrementPartyLifecycle({
            event: 'resumeParty',
            result: 'rejected',
            reason: 'rate_limited',
          });
          return respond({ ok: false, error: 'Too many requests' });
        }
        if (!allowPartyJoinFromIp(socket)) {
          incrementPartyLifecycle({
            event: 'resumeParty',
            result: 'rejected',
            reason: 'rate_limited',
          });
          return respond({ ok: false, error: 'Too many requests' });
        }

        const inviteCode = readString(data?.inviteCode)?.trim().toUpperCase();
        const playerId = readString(data?.playerId)?.trim();

        if (!inviteCode || !playerId) {
          incrementPartyLifecycle({
            event: 'resumeParty',
            result: 'rejected',
            reason: 'party_not_found',
          });
          return respond({ ok: false, error: 'Party not found' });
        }

        const party = getPartyByInviteCode(inviteCode);
        if (!party) {
          socketLogger.warn({ inviteCode, playerId }, 'resumeParty rejected: party not found');
          incrementPartyLifecycle({
            event: 'resumeParty',
            result: 'rejected',
            reason: 'party_not_found',
          });
          return respond({ ok: false, error: 'Party not found' });
        }

        const member = party.members.get(playerId);
        if (!member) {
          incrementPartyLifecycle({
            event: 'resumeParty',
            result: 'rejected',
            reason: 'member_not_found',
          });
          return respond({ ok: false, error: 'Player not in party' });
        }

        if (member.resumeToken !== data.resumeToken) {
          socketLogger.warn(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              playerId,
            },
            'resumeParty rejected: invalid resume token'
          );
          incrementPartyLifecycle({
            event: 'resumeParty',
            result: 'rejected',
            reason: 'invalid_token',
          });
          return respond({ ok: false, error: 'Invalid resume token' });
        }

        // Resuming the same identity is idempotent. Rebinding an already
        // occupied socket would orphan its previous member and party room.
        const boundParty = getPartyBySocket(socket.id);
        if (boundParty && (boundParty !== party || member.socketId !== socket.id)) {
          return respond({ ok: false, error: 'Already in a party' });
        }

        if (member.socketId && member.socketId !== socket.id) {
          // A second tab may take over a session, but the stale socket must
          // no longer receive private party updates or act as this member.
          nsp.sockets.get(member.socketId)?.leave(party.partyId);
          unregisterSocket(member.socketId);
        }
        member.socketId = socket.id;
        member.connected = true;
        // A brief disconnect hands host to another member; give it back to
        // the owner once they are here again.
        if (playerId === party.ownerPlayerId && party.hostPlayerId !== playerId) {
          party.hostPlayerId = playerId;
        }
        registerSocket(socket.id, party.partyId);
        clearPartyCleanup(party.partyId);
        socket.join(party.partyId);
        broadcastPartyAndLobbies(io, party);

        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            playerId,
          },
          'player resumed party session'
        );

        incrementPartyLifecycle({ event: 'resumeParty', result: 'ok' });

        respond({ ok: true, partyView: partyToView(party) });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'resumeParty failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('leaveParty', (data) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'leaveParty');
      try {
        const party = getPartyBySocket(socket.id);
        if (!party) {
          instrumentation.finishRejected();
          return;
        }

        const member = party.members.get(data.playerId);
        if (!member || member.socketId !== socket.id) {
          instrumentation.finishRejected();
          return;
        }

        party.members.delete(data.playerId);
        incrementPartyLifecycle({ event: 'leaveParty', result: 'ok' });
        unregisterSocket(socket.id);
        socket.leave(party.partyId);

        if (party.hostPlayerId === data.playerId) {
          const nextMember = Array.from(party.members.values()).find((m) => m.connected);
          if (nextMember) {
            party.hostPlayerId = nextMember.playerId;
            socketLogger.info(
              {
                partyId: party.partyId,
                inviteCode: party.inviteCode,
                previousHostPlayerId: data.playerId,
                nextHostPlayerId: nextMember.playerId,
              },
              'transferred host after leave'
            );
          } else {
            // No connected member is left to return the party to the lobby, so
            // end the match here — deleteParty also cancels the match timeout
            // that would otherwise have been the only remaining cleanup path.
            cleanupActiveMatchOnPartyExpire(party);
            deleteParty(party.partyId);
            socketLogger.info(
              {
                partyId: party.partyId,
                inviteCode: party.inviteCode,
                playerId: data.playerId,
              },
              'deleted party after last host left'
            );
            broadcastJoinableParties(io);
            instrumentation.finishSuccess();
            return;
          }
        }

        if (party.ownerPlayerId === data.playerId) party.ownerPlayerId = party.hostPlayerId;

        if (party.members.size === 0) {
          cleanupActiveMatchOnPartyExpire(party);
          deleteParty(party.partyId);
          socketLogger.info(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              playerId: data.playerId,
            },
            'deleted empty party after leave'
          );
          broadcastJoinableParties(io);
          instrumentation.finishSuccess();
          return;
        }

        if (connectedMemberCount(party) === 0) {
          schedulePartyCleanup(party.partyId, cleanupActiveMatchOnPartyExpire);
          partyLogger.info(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
            },
            'scheduled party cleanup after all players left'
          );
        }

        settleReturnIfAllAcked(party);
        broadcastPartyAndLobbies(io, party);
        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            playerId: data.playerId,
            remainingMembers: party.members.size,
          },
          'player left party'
        );
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'leaveParty failed unexpectedly');
      }
    });

    socket.on('selectGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'selectGame');
      const respond = instrumentation.wrapCallback(cb);
      try {
        const party = getPartyBySocket(socket.id);
        if (!party) return respond({ ok: false, error: 'Not in a party' });
        const actor = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!actor || actor.playerId !== party.hostPlayerId) {
          socketLogger.warn(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              playerId: actor?.playerId ?? data.playerId,
              gameId: data.gameId,
            },
            'selectGame rejected: actor is not party host'
          );
          return respond({ ok: false, error: 'Only the host can select a game' });
        }
        if (!getGame(data.gameId)) {
          return respond({ ok: false, error: 'Unknown game' });
        }

        party.selectedGameId = data.gameId;
        broadcastPartyAndLobbies(io, party);
        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            gameId: data.gameId,
          },
          'host selected game'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'selectGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('launchGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'launchGame');
      const respond = instrumentation.wrapCallback(cb);
      try {
        const party = getPartyBySocket(socket.id);
        if (!party) return respond({ ok: false, error: 'Not in a party' });
        const actor = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!actor || actor.playerId !== party.hostPlayerId) {
          socketLogger.warn(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              playerId: actor?.playerId ?? data.playerId,
            },
            'launchGame rejected: actor is not party host'
          );
          return respond({ ok: false, error: 'Only the host can launch a game' });
        }
        if (!party.selectedGameId) {
          return respond({ ok: false, error: 'No game selected' });
        }
        if (party.status !== 'lobby') {
          return respond({ ok: false, error: 'Party is not in lobby' });
        }

        const game = getGame(party.selectedGameId);
        if (!game) return respond({ ok: false, error: 'Game not found' });

        const connected = connectedMemberCount(party);
        if (connected < game.definition.minPlayers) {
          return respond({
            ok: false,
            error: `Need at least ${game.definition.minPlayers} players (have ${connected})`,
          });
        }
        if (connected > game.definition.maxPlayers) {
          return respond({
            ok: false,
            error: `Too many players (max ${game.definition.maxPlayers})`,
          });
        }

        const matchKey = nanoid(16);
        const namespace = `/g/${party.selectedGameId}`;

        party.activeMatch = {
          gameId: party.selectedGameId,
          matchKey,
          namespace,
          startedAt: Date.now(),
          locale: normalizeMatchLocale(data.locale),
        };
        party.status = 'in-match';
        party.pendingCleanupMatchKey = null;
        scheduleMatchTimeout(party.partyId, () => triggerMatchTimeout(party));

        broadcastPartyAndLobbies(io, party);
        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            gameId: party.selectedGameId,
            matchKey,
            connectedPlayers: connected,
          },
          'host launched match'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'launchGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('replayGame', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'replayGame');
      const respond = instrumentation.wrapCallback(cb);
      try {
        const party = getPartyBySocket(socket.id);
        if (!party) return respond({ ok: false, error: 'Not in a party' });
        const actor = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!actor || actor.playerId !== party.hostPlayerId) {
          socketLogger.warn(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              playerId: actor?.playerId ?? data.playerId,
              gameId: party.activeMatch?.gameId,
            },
            'replayGame rejected: actor is not party host'
          );
          return respond({ ok: false, error: 'Only the host can replay' });
        }
        if (party.status !== 'in-match' || !party.activeMatch) {
          return respond({ ok: false, error: 'No active match to replay' });
        }

        const game = getGame(party.activeMatch.gameId);
        if (!game) return respond({ ok: false, error: 'Game not found' });

        const connected = connectedMemberCount(party);
        if (connected < game.definition.minPlayers) {
          return respond({
            ok: false,
            error: `Need at least ${game.definition.minPlayers} players`,
          });
        }
        if (connected > game.definition.maxPlayers) {
          return respond({
            ok: false,
            error: `Too many players (max ${game.definition.maxPlayers})`,
          });
        }

        const previousMatchKey = party.activeMatch.matchKey;
        const currentGameId = party.activeMatch.gameId;
        const newMatchKey = nanoid(16);

        party.pendingCleanupMatchKey = previousMatchKey;
        party.activeMatch = {
          gameId: currentGameId,
          matchKey: newMatchKey,
          namespace: party.activeMatch.namespace,
          startedAt: Date.now(),
          locale: normalizeMatchLocale(data.locale ?? party.activeMatch.locale),
        };
        scheduleMatchTimeout(party.partyId, () => triggerMatchTimeout(party));

        broadcastParty(io, party);

        setTimeout(() => {
          try {
            game.cleanupMatch(previousMatchKey);
            partyLogger.info(
              {
                partyId: party.partyId,
                inviteCode: party.inviteCode,
                gameId: currentGameId,
                matchKey: previousMatchKey,
              },
              'cleaned up replayed match'
            );
          } catch (err) {
            partyLogger.warn(
              {
                partyId: party.partyId,
                inviteCode: party.inviteCode,
                matchKey: previousMatchKey,
                err: toLoggableError(err),
              },
              'cleanupMatch failed after replay'
            );
          }
          if (party.pendingCleanupMatchKey === previousMatchKey) {
            party.pendingCleanupMatchKey = null;
          }
        }, 5000);

        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            gameId: currentGameId,
            previousMatchKey,
            newMatchKey,
            connectedPlayers: connected,
          },
          'host replayed match'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'replayGame failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('returnToLobby', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'returnToLobby');
      const respond = instrumentation.wrapCallback(cb);
      try {
        const party = getPartyBySocket(socket.id);
        if (!party) return respond({ ok: false, error: 'Not in a party' });
        const actor = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!actor || actor.playerId !== party.hostPlayerId) {
          socketLogger.warn(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              playerId: actor?.playerId ?? data.playerId,
              gameId: party.activeMatch?.gameId,
              matchKey: party.activeMatch?.matchKey,
            },
            'returnToLobby rejected: actor is not party host'
          );
          return respond({ ok: false, error: 'Only the host can return to lobby' });
        }
        if (!party.activeMatch) {
          return respond({ ok: false, error: 'No active match' });
        }

        const matchToClean = party.activeMatch;
        party.activeMatch = null;
        party.status = 'returning';
        party.returnAcks = new Set();
        clearMatchTimeout(party.partyId);

        broadcastParty(io, party);
        respond({ ok: true });

        const game = getGame(matchToClean.gameId);
        socketLogger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            gameId: matchToClean.gameId,
            matchKey: matchToClean.matchKey,
          },
          'host requested return to lobby'
        );
        scheduleReturnCleanup(io, party, matchToClean.matchKey, game?.cleanupMatch, partyLogger);
      } catch (err) {
        // Note: `respond({ ok: true })` above may already have been sent to
        // the client by the time an error occurs here — do not respond
        // again (the ack callback should fire at most once).
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'returnToLobby failed unexpectedly');
      }
    });

    socket.on('ackReturnedToLobby', (data) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'ackReturnedToLobby');
      try {
        const party = getPartyBySocket(socket.id);
        if (!party || party.status !== 'returning') {
          instrumentation.finishRejected();
          return;
        }

        const member = party.members.get(data?.playerId);
        if (!member || member.socketId !== socket.id) {
          instrumentation.finishRejected();
          return;
        }

        party.returnAcks.add(data.playerId);

        if (settleReturnIfAllAcked(party)) {
          broadcastPartyAndLobbies(io, party);
          socketLogger.info(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
              acknowledgedPlayers: connectedMemberCount(party),
            },
            'all connected players acknowledged lobby return'
          );
        }
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'ackReturnedToLobby failed unexpectedly');
      }
    });

    /** A guest asks for another round. Only a signal: replaying stays the host's decision. */
    socket.on('wantReplay', (_data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'wantReplay');
      const respond = instrumentation.wrapCallback(cb);
      try {
        const party = getPartyBySocket(socket.id);
        const actor =
          party && Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!party || !actor) return respond({ ok: false, error: 'Not in a party' });
        if (party.status !== 'in-match' || !party.activeMatch) {
          return respond({ ok: false, error: 'No active match to replay' });
        }

        const wishes = party.activeMatch.replayWishes ?? [];
        if (!wishes.includes(actor.playerId)) {
          party.activeMatch.replayWishes = [...wishes, actor.playerId];
          broadcastParty(io, party);
        }
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'wantReplay failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    /**
     * Lobby only: no game can drop a single player from a running match (see
     * docs/known-issues.md).
     */
    socket.on('kickMember', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'kickMember');
      const respond = instrumentation.wrapCallback(cb);
      try {
        const targetPlayerId = readString(data?.targetPlayerId);
        if (!targetPlayerId) return respond({ ok: false, error: 'Invalid request' });
        const party = getPartyBySocket(socket.id);
        if (!party) return respond({ ok: false, error: 'Not in a party' });
        const actor = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!actor || actor.playerId !== party.hostPlayerId) {
          socketLogger.warn(
            { partyId: party.partyId, playerId: actor?.playerId },
            'kickMember rejected: actor is not party host'
          );
          return respond({ ok: false, error: 'Only the host can remove players' });
        }
        if (party.status !== 'lobby') {
          return respond({ ok: false, error: 'Party is not in lobby' });
        }
        if (targetPlayerId === actor.playerId) {
          return respond({ ok: false, error: 'You cannot remove yourself' });
        }
        const target = party.members.get(targetPlayerId);
        // Someone who left a moment ago is gone either way.
        if (!target) return respond({ ok: true });

        party.members.delete(targetPlayerId);
        if (party.ownerPlayerId === targetPlayerId) party.ownerPlayerId = actor.playerId;
        if (target.socketId) {
          unregisterSocket(target.socketId);
          const targetSocket = nsp.sockets.get(target.socketId);
          targetSocket?.leave(party.partyId);
          targetSocket?.emit('partyKicked', { reason: 'You were removed from the party.' });
        }

        broadcastPartyAndLobbies(io, party);
        socketLogger.info(
          { partyId: party.partyId, playerId: actor.playerId, targetPlayerId },
          'host removed a player from the party'
        );
        respond({ ok: true });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'kickMember failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('subscribeJoinableParties', () => {
      const instrumentation = startSocketHandlerInstrumentation(
        '/party',
        'subscribeJoinableParties'
      );
      try {
        socket.join(PUBLIC_LOBBIES_ROOM);
        // Immediately push a fresh snapshot so the client can first-paint.
        socket.emit('joinablePartiesUpdate', getJoinablePublicPartiesSnapshot());
        socketLogger.debug({ room: PUBLIC_LOBBIES_ROOM }, 'client subscribed to public lobbies');
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error(
          { err: toLoggableError(err) },
          'subscribeJoinableParties failed unexpectedly'
        );
      }
    });

    socket.on('unsubscribeJoinableParties', () => {
      const instrumentation = startSocketHandlerInstrumentation(
        '/party',
        'unsubscribeJoinableParties'
      );
      try {
        socket.leave(PUBLIC_LOBBIES_ROOM);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error(
          { err: toLoggableError(err) },
          'unsubscribeJoinableParties failed unexpectedly'
        );
      }
    });

    socket.on('listJoinableParties', (cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'listJoinableParties');
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (
          !checkFixedWindowRateLimit(joinableListRateLimit, socket.id, {
            windowMs: JOINABLE_LIST_RATE_LIMIT_WINDOW_MS,
            max: JOINABLE_LIST_RATE_LIMIT_MAX,
          })
        ) {
          incrementPartyLifecycle({
            event: 'listJoinableParties',
            result: 'rejected',
            reason: 'rate_limited',
          });
          return respond({ ok: false, error: 'rate_limited' });
        }
        respond({ ok: true, parties: getJoinablePublicPartiesSnapshot() });
        incrementPartyLifecycle({ event: 'listJoinableParties', result: 'ok' });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error(
          { err: toLoggableError(err) },
          'listJoinableParties failed unexpectedly'
        );
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('setPartyPublic', (data, cb) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'setPartyPublic');
      const respond = instrumentation.wrapCallback(cb);
      try {
        if (!data || typeof data !== 'object') {
          incrementPartyLifecycle({
            event: 'setPartyPublic',
            result: 'rejected',
            reason: 'invalid_request',
          });
          return respond({ ok: false, error: 'Invalid request' });
        }
        const playerId = typeof data.playerId === 'string' ? data.playerId.trim() : '';
        const isPublic = data.isPublic;
        if (!playerId || typeof isPublic !== 'boolean') {
          incrementPartyLifecycle({
            event: 'setPartyPublic',
            result: 'rejected',
            reason: 'invalid_request',
          });
          return respond({ ok: false, error: 'Invalid request' });
        }

        const party = getPartyBySocket(socket.id);
        if (!party) return respond({ ok: false, error: 'Not in a party' });
        const actor = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (!actor || !actor.connected || actor.playerId !== party.hostPlayerId) {
          socketLogger.warn(
            { partyId: party.partyId, playerId, isPublic },
            'setPartyPublic rejected: actor is not party host'
          );
          incrementPartyLifecycle({
            event: 'setPartyPublic',
            result: 'rejected',
            reason: 'not_host',
          });
          return respond({ ok: false, error: 'Only the host can change public listing' });
        }
        // Stale-client rejection: the actor must match the claimed playerId.
        if (actor.playerId !== playerId) {
          incrementPartyLifecycle({
            event: 'setPartyPublic',
            result: 'rejected',
            reason: 'stale_client',
          });
          return respond({ ok: false, error: 'Invalid request' });
        }

        setPartyPublic(party, isPublic);
        broadcastPartyAndLobbies(io, party);
        socketLogger.info(
          { partyId: party.partyId, isPublic, connectedPlayers: connectedMemberCount(party) },
          'host toggled public listing'
        );
        incrementPartyLifecycle({ event: 'setPartyPublic', result: 'ok' });
        respond({ ok: true, isPublic: party.isPublic });
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'setPartyPublic failed unexpectedly');
        respond({ ok: false, error: 'Internal error' });
      }
    });

    socket.on('disconnect', (reason) => {
      const instrumentation = startSocketHandlerInstrumentation('/party', 'disconnect');
      try {
        const party = getPartyBySocket(socket.id);
        if (!party) {
          socketLogger.debug({ reason }, 'party client disconnected before party binding');
          recordNamespaceDisconnect({ namespace: '/party' }, nsp);
          instrumentation.finishSuccess();
          return;
        }

        unregisterSocket(socket.id);

        const member = Array.from(party.members.values()).find((m) => m.socketId === socket.id);
        if (member) {
          member.connected = false;
          member.socketId = null;
        }

        if (member && party.hostPlayerId === member.playerId) {
          const nextConnected = Array.from(party.members.values()).find((m) => m.connected);
          if (nextConnected) {
            party.hostPlayerId = nextConnected.playerId;
          }
        }

        const anyConnected = Array.from(party.members.values()).some((m) => m.connected);
        if (!anyConnected) {
          schedulePartyCleanup(party.partyId, cleanupActiveMatchOnPartyExpire);
          partyLogger.info(
            {
              partyId: party.partyId,
              inviteCode: party.inviteCode,
            },
            'scheduled party cleanup after last disconnect'
          );
        }

        settleReturnIfAllAcked(party);
        broadcastPartyAndLobbies(io, party);
        socketLogger.info(
          {
            reason,
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            playerId: member?.playerId,
            hostPlayerId: party.hostPlayerId,
          },
          'party client disconnected'
        );
        recordNamespaceDisconnect({ namespace: '/party' }, nsp);
        instrumentation.finishSuccess();
      } catch (err) {
        instrumentation.finishError();
        socketLogger.error({ err: toLoggableError(err) }, 'party disconnect handling failed');
      }
    });
  });
}

/**
 * Finishes the return to the lobby once nobody connected still has to
 * acknowledge it. Also called when a member drops or leaves, so the lobby does
 * not wait out the 10 s fallback for someone who is gone. The caller broadcasts.
 */
function settleReturnIfAllAcked(party: PartySession): boolean {
  if (party.status !== 'returning') return false;
  const connected = Array.from(party.members.values()).filter((m) => m.connected);
  if (connected.length === 0 || !connected.every((m) => party.returnAcks.has(m.playerId))) {
    return false;
  }
  party.status = 'lobby';
  party.returnAcks = new Set();
  return true;
}

function scheduleReturnCleanup(
  io: Server,
  party: PartySession,
  matchKey: string,
  cleanupFn: ((key: string) => void) | undefined,
  logger: Logger
): void {
  // Every return starts with a fresh `returnAcks` Set, so its identity marks
  // this particular return. Without the check, a later return started within
  // the 10 s window would be forced into the lobby early by this timer.
  const returnAcks = party.returnAcks;
  setTimeout(() => {
    if (party.status === 'returning' && party.returnAcks === returnAcks) {
      party.status = 'lobby';
      party.returnAcks = new Set();
      broadcastPartyAndLobbies(io, party);
      logger.info(
        {
          partyId: party.partyId,
          inviteCode: party.inviteCode,
          matchKey,
        },
        'return-to-lobby timeout completed'
      );
    }
    if (cleanupFn) {
      try {
        cleanupFn(matchKey);
        logger.info(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            matchKey,
          },
          'cleaned up finished match'
        );
      } catch (err) {
        logger.warn(
          {
            partyId: party.partyId,
            inviteCode: party.inviteCode,
            matchKey,
            err: toLoggableError(err),
          },
          'cleanupMatch failed while returning to lobby'
        );
      }
    }
  }, 10000);
}
