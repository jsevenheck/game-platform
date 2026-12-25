import type { Server } from 'socket.io';
import { createComponentLogger } from '../../../../apps/platform/server/logging/logger';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../core/src/constants';
import { deleteRoomByCode, getRoomBySession } from './models/room';
import { registerWortsperre } from './socketHandlers';
import { getCardLibrary } from './utils/cardLibrary';

interface GameDefinition {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
}

export const definition: GameDefinition = {
  id: 'wortsperre',
  name: 'Wortsperre',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
};

const gameLogger = createComponentLogger('game-server', { gameId: definition.id });

export function register(io: Server, namespace = `/g/${definition.id}`): void {
  // Eagerly validate and cache the bundled card files during server startup.
  getCardLibrary('en');
  getCardLibrary('de');
  return registerWortsperre(io, namespace, gameLogger);
}

export function cleanupMatch(matchKey: string): void {
  const room = getRoomBySession(matchKey);
  if (room) {
    deleteRoomByCode(room.roomCode);
    gameLogger.info({ matchKey, roomCode: room.roomCode }, 'cleaned up wortsperre match');
    return;
  }
  gameLogger.debug({ matchKey }, 'wortsperre cleanup requested for unknown match');
}
