import {
  MAX_COORDINATE,
  MAX_DRAWING_POINTS,
  MAX_STROKES,
  MAX_STROKE_POINTS,
  MAX_TEXT_LENGTH,
} from '../core/src/constants';
import { compactPath, hasRoomFor, normalizeDrawing } from '../core/src/drawing';
import { normalizeText } from '../core/src/text';

const stroke = (points: unknown, extra: object = {}) => ({ color: 1, brush: 0, points, ...extra });

describe('normalizeText', () => {
  it('tidies whitespace and invisible characters but keeps emoji', () => {
    expect(normalizeText('  Ein \n Hund\u200B bellt ')).toBe('Ein Hund bellt');
    expect(normalizeText('👩‍🚀')).toBe('👩‍🚀');
  });
  it.each([undefined, 5, '', '   ', '\u200B\u0000', 'x'.repeat(MAX_TEXT_LENGTH + 1)])(
    'rejects %j',
    (value) => expect(normalizeText(value)).toBeNull()
  );
});

describe('normalizeDrawing', () => {
  it('accepts dots and lines and drops unknown fields', () => {
    expect(normalizeDrawing([stroke([1, 2], { evil: 'x' }), stroke([0, 0, 999, 999])])).toEqual([
      { color: 1, brush: 0, points: [1, 2] },
      { color: 1, brush: 0, points: [0, 0, 999, 999] },
    ]);
  });
  const malformed: unknown[] = [
    null,
    'x',
    [],
    [null],
    [stroke([])],
    [stroke([1])],
    [stroke([1, 2, 3])],
    [stroke([1.5, 2])],
    [stroke([-1, 2])],
    [stroke([1, MAX_COORDINATE + 1])],
    [stroke([NaN, 2])],
    [stroke(['1', 2])],
    [stroke({ length: 2 })],
    [stroke([1, 2], { color: 12 })],
    [stroke([1, 2], { color: '__proto__' })],
    [stroke([1, 2], { brush: -1 })],
    [stroke(Array(MAX_STROKE_POINTS * 2 + 2).fill(1))],
    Array(MAX_STROKES + 1).fill(stroke([1, 2])),
    Array(Math.floor(MAX_DRAWING_POINTS / MAX_STROKE_POINTS) + 1).fill(
      stroke(Array(MAX_STROKE_POINTS * 2).fill(1))
    ),
  ];
  // Wrapped in objects, because `it.each` would spread the arrays.
  it.each(malformed.map((input) => ({ input })))('rejects malformed input %#', ({ input }) =>
    expect(normalizeDrawing(input)).toBeNull()
  );

  it('keeps the largest allowed drawing below the 64 KB message limit', () => {
    const perStroke = Math.floor(MAX_DRAWING_POINTS / MAX_STROKES);
    const strokes = Array.from({ length: MAX_STROKES }, () =>
      stroke(Array(perStroke * 2).fill(MAX_COORDINATE), { color: 11 })
    );
    expect(normalizeDrawing(strokes)).not.toBeNull();
    const message = JSON.stringify(['submitDrawing', { roomCode: 'ABCD', step: 11, strokes }]);
    expect(message.length + 100).toBeLessThan(64 * 1024);
    expect(hasRoomFor(strokes as never, 1)).toBe(false);
  });
});

describe('compactPath', () => {
  it('keeps corners and drops points on a straight line', () => {
    expect(compactPath([0, 0, 50, 0, 100, 0, 100, 50, 100, 100])).toEqual([0, 0, 100, 0, 100, 100]);
  });
  it('keeps a tap as a dot', () => {
    expect(compactPath([5, 5, 5, 5])).toEqual([5, 5]);
  });
  it('fits any scribble into one valid stroke', () => {
    const raw = Array.from(
      { length: 6000 },
      (_, i) => 500 + 480 * Math.sin(i * (i % 2 ? 1.7 : 2.3))
    );
    const points = compactPath(raw);
    expect(points.length / 2).toBeLessThanOrEqual(MAX_STROKE_POINTS);
    expect(normalizeDrawing([stroke(points)])).not.toBeNull();
  });
});
