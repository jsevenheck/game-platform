import { MAX_VISIBLE_GUESSES } from '../../../core/src/constants';
import { maskWord } from '../../../core/src/rules';
import type { GuessView, RoomView, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { revealedPositions } from './roundManager';

/** Those who still have to guess the word must not receive it. */
function canSeeWord(room: ServerRoom, viewerId: string): boolean {
  if (room.phase === 'reveal' || viewerId === room.drawerId) return true;
  return findPlayer(room, viewerId)?.solved ?? false;
}

/** Close guesses would help the others, so only their author and people who know the word see them. */
function visibleGuesses(room: ServerRoom, viewerId: string): GuessView[] {
  const knowsWord = canSeeWord(room, viewerId);
  return room.guesses
    .filter((guess) => guess.result !== 'close' || knowsWord || guess.playerId === viewerId)
    .slice(-MAX_VISIBLE_GUESSES)
    .map(({ id, playerId, text, result }) => ({
      id,
      playerId,
      text: result === 'correct' ? null : text,
      result,
    }));
}

export function buildRoomView(
  room: ServerRoom,
  viewerId: string,
  now: number = Date.now()
): RoomView {
  return {
    roomCode: room.roomCode,
    phase: room.phase,
    passes: room.passes,
    drawSeconds: room.drawSeconds,
    currentTurn: room.currentTurn,
    totalTurns: room.totalTurns,
    players: room.players.map(({ id, name, isHost, connected, points, turnPoints, solved }) => ({
      id,
      name,
      isHost,
      connected,
      points,
      turnPoints,
      solved,
    })),
    drawerId: room.drawerId,
    remainingMs: room.deadline === null ? null : Math.max(0, room.deadline - now),
    mask:
      room.phase === 'drawing' && room.word
        ? maskWord(room.word.text, revealedPositions(room, now))
        : [],
    guesses: visibleGuesses(room, viewerId),
    endReason: room.endReason,
    me: {
      choices:
        room.phase === 'choosing' && viewerId === room.drawerId
          ? room.choices.map((word) => word.text)
          : [],
      word: room.word && canSeeWord(room, viewerId) ? room.word.text : null,
    },
  };
}
