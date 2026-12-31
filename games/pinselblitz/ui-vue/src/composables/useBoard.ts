import { ref, shallowRef } from 'vue';
import { applyBoardOp, emptyBoard } from '@shared/board';
import type { Board, BoardOp } from '@shared/types';

/**
 * The drawing of the current turn. The board changes in place many times per
 * second, so `version` tells the canvas when to repaint.
 */
export function useBoard() {
  const board = shallowRef<Board>(emptyBoard());
  const version = ref(0);
  /** Goes up whenever the server state replaces the board; a running stroke must stop then. */
  const generation = ref(0);

  function apply(op: BoardOp): boolean {
    const changed = applyBoardOp(board.value, op);
    if (changed) version.value += 1;
    return changed;
  }
  function replace(next: Board = emptyBoard()) {
    board.value = next;
    version.value += 1;
    generation.value += 1;
  }
  return { board, version, generation, apply, replace };
}
