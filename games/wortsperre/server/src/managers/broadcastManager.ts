import { teamOfTurn } from '../../../core/src/rules';
import type { RoomView, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';

/** Whoever has to guess the card must not receive it: only the explainer and the other team do. */
function canSeeCard(room: ServerRoom, viewerId: string): boolean {
  if (viewerId === room.explainerId) return true;
  const viewer = findPlayer(room, viewerId);
  return viewer !== undefined && viewer.team !== teamOfTurn(room.currentTurn);
}

export function buildRoomView(
  room: ServerRoom,
  viewerId: string,
  now: number = Date.now()
): RoomView {
  const inTurn = room.phase !== 'lobby' && room.phase !== 'ended';
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    rounds: room.rounds,
    turnSeconds: room.turnSeconds,
    currentTurn: room.currentTurn,
    totalTurns: room.totalTurns,
    players: room.players.map(({ id, name, isHost, connected, team }) => ({
      id,
      name,
      isHost,
      connected,
      team,
    })),
    activeTeam: inTurn ? teamOfTurn(room.currentTurn) : null,
    explainerId: room.explainerId,
    remainingMs: room.deadline === null ? null : Math.max(0, room.deadline - now),
    scores: { ...room.scores },
    turnCards: room.turnCards.map((card) => ({ ...card })),
    me: { card: room.card && canSeeCard(room, viewerId) ? room.card : null },
  };
}
