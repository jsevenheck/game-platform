import type { Server } from 'socket.io';
import { createComponentLogger } from '../../../../apps/platform/server/logging/logger';
import { MAX_PLAYERS, MIN_PLAYERS } from '../../core/src/constants';
import { deleteRoomByCode, getRoomBySession } from './models/room';
import { registerBluffQuiz } from './socketHandlers';
import { getQuestionLibrary } from './utils/questionLibrary';

interface GameDefinition {
  id: string;
  name: string;
  minPlayers: number;
  maxPlayers: number;
}

export const definition: GameDefinition = {
  id: 'bluff-quiz',
  name: 'Bluff Quiz',
  minPlayers: MIN_PLAYERS,
  maxPlayers: MAX_PLAYERS,
};

const gameLogger = createComponentLogger('game-server', { gameId: definition.id });

export function register(io: Server, namespace = `/g/${definition.id}`): void {
  // Eagerly validate and cache the bundled question files during server startup.
  for (const mode of ['words', 'numbers'] as const) {
    getQuestionLibrary('en', mode);
    getQuestionLibrary('de', mode);
  }
  return registerBluffQuiz(io, namespace, gameLogger);
}

export function cleanupMatch(matchKey: string): void {
  const room = getRoomBySession(matchKey);
  if (room) {
    deleteRoomByCode(room.roomCode);
    gameLogger.info({ matchKey, roomCode: room.roomCode }, 'cleaned up bluff-quiz match');
    return;
  }
  gameLogger.debug({ matchKey }, 'bluff-quiz cleanup requested for unknown match');
}
