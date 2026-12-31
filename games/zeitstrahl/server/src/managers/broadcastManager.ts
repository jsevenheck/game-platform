import type { RoomView, ServerRoom } from '../../../core/src/types';
import { isPlayerDone } from './roundManager';

/**
 * Builds the view for one player. Until the reveal it contains neither the year
 * of the current event nor the choices of the others.
 */
export function buildRoomView(
  room: ServerRoom,
  viewerId: string,
  now: number = Date.now()
): RoomView {
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    currentRound: room.currentRound,
    totalRounds: room.totalRounds,
    answerSeconds: room.answerSeconds,
    timeline: room.timeline.map(({ year, text }) => ({ year, text })),
    eventText: room.event?.text ?? null,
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
      hits: room.hits.get(player.id) ?? 0,
    })),
    remainingMs: room.deadline === null ? null : Math.max(0, room.deadline - now),
    me: { gap: room.picks.get(viewerId)?.gap ?? null },
  };
}
