import type { RoomView, ServerRoom } from '../../../core/src/types';
import { isPlayerDone } from './roundManager';

/** Builds the view for one player. Everything secret is either omitted or limited to `me`. */
export function buildRoomView(room: ServerRoom, viewerId: string): RoomView {
  const revealed = room.phase === 'reveal' || room.phase === 'ended';
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    currentRound: room.currentRound,
    totalRounds: room.totalRounds,
    mode: room.mode,
    question: room.question?.text ?? null,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      isHost: player.isHost,
      connected: player.connected,
      isDone: isPlayerDone(room, player.id),
    })),
    options: room.phase === 'voting' ? room.options.map(({ id, text }) => ({ id, text })) : [],
    result: revealed ? room.roundResult : null,
    scores: room.players.map((player) => ({
      playerId: player.id,
      name: player.name,
      points: room.scores.get(player.id) ?? 0,
    })),
    me: {
      bluff: room.bluffs.get(viewerId) ?? null,
      knewAnswer: room.knewAnswerIds.has(viewerId),
      ownOptionId: room.options.find((option) => option.authorIds.includes(viewerId))?.id ?? null,
      votedOptionId: room.votes.get(viewerId) ?? null,
    },
  };
}
