import { nanoid } from 'nanoid';
import { createSocketIndex } from '../../../../../apps/platform/server/party/gameAuth';
import type { ServerPlayer } from '../../../core/src/types';

export const socketIndex = createSocketIndex();

export function createPlayer(name: string, isHost: boolean, playerId: string): ServerPlayer {
  return {
    id: playerId,
    name,
    socketId: '',
    isHost,
    connected: true,
    disconnectedAt: null,
    resumeToken: nanoid(24),
    points: 0,
    turnPoints: 0,
    solved: false,
  };
}
