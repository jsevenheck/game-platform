import {
  BRUSHES,
  COLORS,
  MAX_COORDINATE,
  MAX_DRAWING_POINTS,
  MAX_STROKES,
  MAX_STROKE_POINTS,
} from './constants';
import type { Stroke } from './types';

function isIndexOf(list: readonly unknown[], value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) < list.length;
}

function isCoordinate(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= MAX_COORDINATE;
}

export function countPoints(strokes: readonly Stroke[]): number {
  return strokes.reduce((sum, stroke) => sum + stroke.points.length / 2, 0);
}

/** Whether the drawing can take another stroke with `points` points. */
export function hasRoomFor(strokes: readonly Stroke[], points: number): boolean {
  return strokes.length < MAX_STROKES && countPoints(strokes) + points <= MAX_DRAWING_POINTS;
}

/** Validates a client drawing and copies only the known fields; null when anything is off. */
export function normalizeDrawing(input: unknown): Stroke[] | null {
  if (!Array.isArray(input) || input.length === 0 || input.length > MAX_STROKES) return null;
  const strokes: Stroke[] = [];
  let total = 0;
  for (const value of input as unknown[]) {
    if (typeof value !== 'object' || value === null) return null;
    const { color, brush, points } = value as Record<string, unknown>;
    if (!isIndexOf(COLORS, color) || !isIndexOf(BRUSHES, brush)) return null;
    if (!Array.isArray(points) || points.length < 2 || points.length % 2 !== 0) return null;
    total += points.length / 2;
    if (points.length / 2 > MAX_STROKE_POINTS || total > MAX_DRAWING_POINTS) return null;
    if (!points.every(isCoordinate)) return null;
    strokes.push({ color, brush, points: [...points] });
  }
  return strokes;
}

function squaredDistance(points: readonly number[], i: number, a: number, b: number): number {
  const x = points[i * 2]!;
  const y = points[i * 2 + 1]!;
  const ax = points[a * 2]!;
  const ay = points[a * 2 + 1]!;
  const dx = points[b * 2]! - ax;
  const dy = points[b * 2 + 1]! - ay;
  const length = dx * dx + dy * dy;
  const part = length ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / length)) : 0;
  return (x - ax - part * dx) ** 2 + (y - ay - part * dy) ** 2;
}

/** Ramer–Douglas–Peucker: drops points that lie closer than `tolerance` to the line. */
function simplify(points: readonly number[], tolerance: number): number[] {
  const count = points.length / 2;
  const keep = new Set([0, count - 1]);
  const open: [number, number][] = [[0, count - 1]];
  while (open.length) {
    const [start, end] = open.pop()!;
    let farthest = -1;
    let distance = tolerance * tolerance;
    for (let i = start + 1; i < end; i += 1) {
      const candidate = squaredDistance(points, i, start, end);
      if (candidate > distance) {
        distance = candidate;
        farthest = i;
      }
    }
    if (farthest < 0) continue;
    keep.add(farthest);
    open.push([start, farthest], [farthest, end]);
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [points[i * 2]!, points[i * 2 + 1]!]);
}

/** Reduces a raw pointer path until it fits into one stroke. */
export function compactPath(raw: readonly number[]): number[] {
  const points: number[] = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const x = Math.round(Math.max(0, Math.min(MAX_COORDINATE, raw[i]!)));
    const y = Math.round(Math.max(0, Math.min(MAX_COORDINATE, raw[i + 1]!)));
    if (points[points.length - 2] !== x || points[points.length - 1] !== y) points.push(x, y);
  }
  if (points.length <= 2) return points;
  let tolerance = 1;
  let result = simplify(points, tolerance);
  while (result.length / 2 > MAX_STROKE_POINTS) {
    tolerance *= 1.5;
    result = simplify(points, tolerance);
  }
  return result;
}
