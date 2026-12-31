import { findClosestPair } from '../../../core/src/rules';
import type { RoomView, ServerRoom } from '../../../core/src/types';
import { isPlayerDone } from './roundManager';

/** Builds the view for one player. Until the reveal it only contains the own list. */
export function buildRoomView(room: ServerRoom, viewerId: string): RoomView {
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    currentRound: room.currentRound,
    totalRounds: room.totalRounds,
    topic: room.topic && { title: room.topic.title, items: room.topic.items },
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
    })),
    closestPair: room.phase === 'ended' ? findClosestPair(room.history) : null,
    me: { list: room.lists.get(viewerId) ?? null },
  };
}
