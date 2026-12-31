import { Gauge } from '@prometheus-io/client';
import { metricsRegistry } from './registry';
import { getPartySnapshot } from '../party/partyStore';
import { getJoinablePublicPartiesSnapshot } from '../party/publicLobbies';
import { getRoomSnapshot as getBlackoutRoomSnapshot } from '../../../../games/blackout/server/src/models/room';
import { getRoomSnapshot as getImposterRoomSnapshot } from '../../../../games/imposter/server/src/models/room';
import { getRoomSnapshot as getSecretSignalsRoomSnapshot } from '../../../../games/secret-signals/server/src/models/room';
import { getRoomSnapshot as getFlip7RoomSnapshot } from '../../../../games/flip7/server/src/models/room';
import { getRoomSnapshot as getScoutRoomSnapshot } from '../../../../games/scout/server/src/models/room';
import { getRoomSnapshot as getEstimateRoomSnapshot } from '../../../../games/estimate/server/src/models/room';
import { getRoomSnapshot as getKritzelagentRoomSnapshot } from '../../../../games/kritzelagent/server/src/models/room';
import { getRoomSnapshot as getHerdMentalityRoomSnapshot } from '../../../../games/herd-mentality/server/src/models/room';
import { getRoomSnapshot as getBluffQuizRoomSnapshot } from '../../../../games/bluff-quiz/server/src/models/room';
import { getRoomSnapshot as getKrakelpostRoomSnapshot } from '../../../../games/krakelpost/server/src/models/room';
import { getRoomSnapshot as getFingerzeigRoomSnapshot } from '../../../../games/fingerzeig/server/src/models/room';
import { getRoomSnapshot as getPeilungRoomSnapshot } from '../../../../games/peilung/server/src/models/room';
import { getRoomSnapshot as getWortsperreRoomSnapshot } from '../../../../games/wortsperre/server/src/models/room';
import { getRoomSnapshot as getPinselblitzRoomSnapshot } from '../../../../games/pinselblitz/server/src/models/room';
import { getRoomSnapshot as getTierlistRoomSnapshot } from '../../../../games/tierlist/server/src/models/room';
import { getRoomSnapshot as getZeitstrahlRoomSnapshot } from '../../../../games/zeitstrahl/server/src/models/room';

/**
 * Metrics in this file are process-local in-memory gauges.
 * In horizontally scaled environments, each process reports its own local values.
 * Gauges are registered on the shared metricsRegistry from registry.ts.
 */

/** Room snapshot per game id. Every game in the server registry belongs here. */
const roomSnapshots: Record<string, () => { roomCount: number; connectedPlayers: number }> = {
  blackout: getBlackoutRoomSnapshot,
  imposter: getImposterRoomSnapshot,
  'secret-signals': getSecretSignalsRoomSnapshot,
  flip7: getFlip7RoomSnapshot,
  scout: getScoutRoomSnapshot,
  estimate: getEstimateRoomSnapshot,
  kritzelagent: getKritzelagentRoomSnapshot,
  'herd-mentality': getHerdMentalityRoomSnapshot,
  'bluff-quiz': getBluffQuizRoomSnapshot,
  krakelpost: getKrakelpostRoomSnapshot,
  fingerzeig: getFingerzeigRoomSnapshot,
  peilung: getPeilungRoomSnapshot,
  wortsperre: getWortsperreRoomSnapshot,
  pinselblitz: getPinselblitzRoomSnapshot,
  tierlist: getTierlistRoomSnapshot,
  zeitstrahl: getZeitstrahlRoomSnapshot,
};

const partiesActiveGauge = new Gauge({
  name: 'platform_parties_active',
  help: 'Current number of active parties in this server process.',
  registers: [metricsRegistry],
  collect() {
    this.set(getPartySnapshot().totalParties);
  },
});

const partyMembersConnectedGauge = new Gauge({
  name: 'platform_party_members_connected',
  help: 'Current number of connected party members in this server process.',
  registers: [metricsRegistry],
  collect() {
    this.set(getPartySnapshot().connectedMembers);
  },
});

const roomsActiveGauge = new Gauge({
  name: 'platform_match_active',
  help: 'Current number of active rooms by game in this server process.',
  labelNames: ['game_id'],
  registers: [metricsRegistry],
  collect() {
    for (const [gameId, getSnapshot] of Object.entries(roomSnapshots)) {
      this.labels(gameId).set(getSnapshot().roomCount);
    }
  },
});

const roomPlayersConnectedGauge = new Gauge({
  name: 'platform_room_players_connected',
  help: 'Current number of connected room players by game in this server process.',
  labelNames: ['game_id'],
  registers: [metricsRegistry],
  collect() {
    for (const [gameId, getSnapshot] of Object.entries(roomSnapshots)) {
      this.labels(gameId).set(getSnapshot().connectedPlayers);
    }
  },
});

const activeConnectionsGauge = new Gauge({
  name: 'platform_engine_connections',
  help: 'Current number of active Socket.IO engine connections in this server process.',
  registers: [metricsRegistry],
});

const publicLobbiesGauge = new Gauge({
  name: 'platform_public_lobbies',
  help: 'Current number of publicly listed joinable lobbies in this server process.',
  registers: [metricsRegistry],
  collect() {
    this.set(getJoinablePublicPartiesSnapshot().length);
  },
});

export function setActiveConnections(count: number): void {
  activeConnectionsGauge.set(count);
}

export function initializeMetrics(): void {
  // Instantiation performs registration. Keep references so gauges are retained.
  void partiesActiveGauge;
  void partyMembersConnectedGauge;
  void roomsActiveGauge;
  void roomPlayersConnectedGauge;
  void publicLobbiesGauge;
  setActiveConnections(0);
}
