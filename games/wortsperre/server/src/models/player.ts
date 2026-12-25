import { nanoid } from 'nanoid';
import { createSocketIndex } from '../../../../../apps/platform/server/party/gameAuth';
import type { ServerPlayer, TeamId } from '../../../core/src/types';

export const socketIndex = createSocketIndex();

export function createPlayer(
  name: string,
  isHost: boolean,
  playerId: string,
  team: TeamId
): ServerPlayer {
  return {
    id: playerId,
    name,
    socketId: '',
    isHost,
    team,
    connected: true,
    disconnectedAt: null,
    resumeToken: nanoid(24),
  };
}
