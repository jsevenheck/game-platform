import { BRUSHES, COLORS, MAX_COORDINATE } from '@shared/constants';
import type { Stroke } from '@shared/types';

const SCALE = MAX_COORDINATE + 1;

/** Paints a whole drawing and adapts the canvas resolution to its displayed size. */
export function paintDrawing(canvas: HTMLCanvasElement, strokes: readonly Stroke[]): void {
  const context = canvas.getContext('2d');
  const { width, height } = canvas.getBoundingClientRect();
  if (!context || !width || !height) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  context.fillStyle = COLORS[0];
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.lineCap = 'round';
  context.lineJoin = 'round';

  for (const { color, brush, points } of strokes) {
    const x = (index: number) => (points[index * 2]! / SCALE) * canvas.width;
    const y = (index: number) => (points[index * 2 + 1]! / SCALE) * canvas.height;
    const last = points.length / 2 - 1;
    context.strokeStyle = COLORS[color] ?? COLORS[1];
    context.lineWidth = (BRUSHES[brush]! / SCALE) * canvas.width;
    context.beginPath();
    context.moveTo(x(0), y(0));
    // Curves through the midpoints hide the corners that simplifying leaves behind.
    for (let i = 1; i < last; i += 1)
      context.quadraticCurveTo(x(i), y(i), (x(i) + x(i + 1)) / 2, (y(i) + y(i + 1)) / 2);
    // A line to its own start draws a dot thanks to the round caps.
    context.lineTo(x(last), y(last));
    context.stroke();
  }
}
