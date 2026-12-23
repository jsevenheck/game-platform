import type { RoomView, ServerRoom, Sheet, SheetView } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { KrakelpostError, getTask, isPlayerDone } from './roundManager';

function buildSheet(room: ServerRoom, { playerId, ...content }: Sheet): SheetView {
  const authorName = playerId === null ? null : (findPlayer(room, playerId)?.name ?? null);
  return { ...content, authorName };
}

/** Builds the view for one player: during play only the own task, later what has been revealed. */
export function buildRoomView(
  room: ServerRoom,
  viewerId: string,
  now: number = Date.now()
): RoomView {
  const chain = room.phase === 'reveal' ? room.chains[room.revealChain] : undefined;
  const isOver = room.phase === 'reveal' || room.phase === 'ended';
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    settings: room.settings,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      isHost: player.isHost,
      connected: player.connected,
      isDone: isPlayerDone(room, player.id),
    })),
    step: room.step,
    totalSteps: room.totalSteps,
    remainingMs: room.deadline === null ? null : Math.max(0, room.deadline - now),
    task: isPlayerDone(room, viewerId) ? null : getTask(room, viewerId),
    isSpectator: room.phase === 'playing' && !room.order.includes(viewerId),
    chainOwners: isOver ? room.order.map((id) => findPlayer(room, id)?.name ?? '') : [],
    reveal: chain
      ? {
          chainIndex: room.revealChain,
          sheets: chain.slice(0, room.revealedSheets).map((sheet) => buildSheet(room, sheet)),
          totalSheets: chain.length,
        }
      : null,
  };
}

/** One complete chain. Not part of the room view, because all drawings together can be large. */
export function buildChain(room: ServerRoom, chainIndex: number): SheetView[] {
  if (room.phase !== 'ended')
    throw new KrakelpostError(`Cannot browse the chains in phase ${room.phase}`);
  const chain = room.chains[chainIndex];
  if (!chain) throw new KrakelpostError('Chain not found');
  return chain.map((sheet) => buildSheet(room, sheet));
}
