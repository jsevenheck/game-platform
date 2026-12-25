import type { RoomView, ServerRoom } from '../../../core/src/types';
import { isPlayerDone } from './roundManager';

/** Builds the view for one player. Until the reveal it only contains the own vote. */
export function buildRoomView(room: ServerRoom, viewerId: string): RoomView {
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    currentRound: room.currentRound,
    totalRounds: room.totalRounds,
    prompt: room.prompt?.text ?? null,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      isHost: player.isHost,
      connected: player.connected,
      isDone: isPlayerDone(room, player.id),
    })),
    result: room.roundResult,
    scores: room.players.map((player) => ({
      playerId: player.id,
      name: player.name,
      points: room.scores.get(player.id) ?? 0,
      votesReceived: room.votesReceived.get(player.id) ?? 0,
    })),
    me: { targetId: room.votes.get(viewerId) ?? null },
  };
}
