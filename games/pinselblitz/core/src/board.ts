import {
  BRUSHES,
  COLORS,
  MAX_BOARD_POINTS,
  MAX_COORDINATE,
  MAX_OP_POINTS,
  MAX_STROKES,
} from './constants';
import type { Board, BoardOp } from './types';

export function emptyBoard(): Board {
  return { strokes: [], cleared: [] };
}

function isIndexOf(list: readonly unknown[], value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < list.length;
}

function readPoints(value: unknown): number[] | null {
  if (!Array.isArray(value) || value.length < 2 || value.length % 2 !== 0) return null;
  if (value.length / 2 > MAX_OP_POINTS) return null;
  const valid = value.every(
    (part: unknown) =>
      Number.isInteger(part) && (part as number) >= 0 && (part as number) <= MAX_COORDINATE
  );
  return valid ? [...(value as number[])] : null;
}

/** Validates a client message and copies only the known fields; null when anything is off. */
export function readBoardOp(input: unknown): BoardOp | null {
  if (typeof input !== 'object' || input === null) return null;
  const { type, color, brush, points, stroke } = input as Record<string, unknown>;
  if (type === 'undo' || type === 'clear') return { type };
  if (type !== 'start' && type !== 'extend') return null;
  const path = readPoints(points);
  if (!path) return null;
  if (type === 'extend')
    return Number.isInteger(stroke) ? { type, stroke: stroke as number, points: path } : null;
  if (!isIndexOf(COLORS, color) || !isIndexOf(BRUSHES, brush)) return null;
  return { type, color, brush, points: path };
}

function countPoints(board: Board): number {
  return board.strokes.reduce((sum, stroke) => sum + stroke.points.length / 2, 0);
}

/**
 * Applies one step to the board. Server and clients share this function, so
 * they always end up with the same picture. Returns false when it is not possible.
 */
export function applyBoardOp(board: Board, op: BoardOp): boolean {
  switch (op.type) {
    case 'undo':
      if (board.strokes.length) {
        board.strokes.pop();
        return true;
      }
      if (!board.cleared.length) return false;
      board.strokes = board.cleared;
      board.cleared = [];
      return true;
    case 'clear':
      if (!board.strokes.length) return false;
      board.cleared = board.strokes;
      board.strokes = [];
      return true;
    case 'start':
      if (board.strokes.length >= MAX_STROKES) return false;
      if (countPoints(board) + op.points.length / 2 > MAX_BOARD_POINTS) return false;
      board.cleared = [];
      board.strokes.push({ color: op.color, brush: op.brush, points: [...op.points] });
      return true;
    case 'extend': {
      const stroke = board.strokes[board.strokes.length - 1];
      if (!stroke || op.stroke !== board.strokes.length - 1) return false;
      if (countPoints(board) + op.points.length / 2 > MAX_BOARD_POINTS) return false;
      stroke.points.push(...op.points);
      return true;
    }
  }
}
