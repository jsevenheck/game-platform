import type { RoomView, ServerRoom } from '../../../core/src/types';
import { getClueGiverId, isPlayerDone } from './roundManager';

/** Builds the view for one player. Until the reveal only the clue giver knows the target. */
export function buildRoomView(room: ServerRoom, viewerId: string): RoomView {
  const clueGiverId = room.phase === 'ended' ? null : getClueGiverId(room);
  const isActiveClueGiver =
    viewerId === clueGiverId && (room.phase === 'clue' || room.phase === 'guessing');
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    mode: room.mode,
    passes: room.passes,
    currentRound: room.currentRound,
    totalRounds: room.totalRounds,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      isHost: player.isHost,
      connected: player.connected,
      isDone: isPlayerDone(room, player.id),
    })),
    clueGiverId,
    scale: room.scale && { left: room.scale.left, right: room.scale.right },
    clue: room.clue,
    result: room.turnResult,
    scores: room.players.map((player) => ({
      playerId: player.id,
      name: player.name,
      points: room.scores.get(player.id) ?? 0,
    })),
    team: { ...room.team },
    me: {
      target: isActiveClueGiver ? room.target : null,
      canSwapScale: isActiveClueGiver && room.phase === 'clue' && !room.scaleSwapped,
      guess: room.guesses.get(viewerId) ?? null,
    },
  };
}
