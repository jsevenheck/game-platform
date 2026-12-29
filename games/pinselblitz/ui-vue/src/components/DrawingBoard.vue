<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Board, BoardOp } from '@shared/types';
import { MAX_COORDINATE, MAX_OP_POINTS } from '@shared/constants';
import { paintDrawing } from '../utils/paint';

/** How often a running stroke is sent to the others. */
const SEND_INTERVAL_MS = 70;
/** Closer samples do not change the picture and only cost points. */
const MIN_DISTANCE = 3;

const props = withDefaults(
  defineProps<{
    board: Board;
    version: number;
    generation: number;
    label: string;
    /** Applies a step and says whether it worked. Without it the board only shows the drawing. */
    draw?: (op: BoardOp) => boolean;
    color?: number;
    brush?: number;
  }>(),
  { draw: undefined, color: 1, brush: 1 }
);
const canvas = ref<HTMLCanvasElement | null>(null);
let activePointer: number | null = null;
/** Index of the running stroke. */
let stroke = 0;
let lastX = -1;
let lastY = -1;
let buffer: number[] = [];
let sendTimer: ReturnType<typeof setInterval> | undefined;
let frame = 0;
let resizeObserver: ResizeObserver | undefined;

function paint() {
  if (canvas.value) paintDrawing(canvas.value, props.board.strokes);
}
function paintSoon() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paint);
}

function position(event: PointerEvent): [number, number] {
  const bounds = canvas.value!.getBoundingClientRect();
  const clamp = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * MAX_COORDINATE);
  return [
    clamp((event.clientX - bounds.left) / bounds.width),
    clamp((event.clientY - bounds.top) / bounds.height),
  ];
}
function flush() {
  while (buffer.length) {
    const points = buffer.splice(0, MAX_OP_POINTS * 2);
    if (props.draw?.({ type: 'extend', stroke, points })) continue;
    stop();
    return;
  }
}
function start(event: PointerEvent) {
  if (!props.draw || activePointer !== null || event.button !== 0) return;
  const point = position(event);
  stroke = props.board.strokes.length;
  if (!props.draw({ type: 'start', color: props.color, brush: props.brush, points: point })) return;
  activePointer = event.pointerId;
  canvas.value!.setPointerCapture(event.pointerId);
  [lastX, lastY] = point;
  sendTimer = setInterval(flush, SEND_INTERVAL_MS);
}
function move(event: PointerEvent) {
  if (event.pointerId !== activePointer) return;
  const samples = event.getCoalescedEvents?.() ?? [];
  for (const sample of samples.length ? samples : [event]) {
    const [x, y] = position(sample);
    if (Math.hypot(x - lastX, y - lastY) < MIN_DISTANCE) continue;
    buffer.push(x, y);
    [lastX, lastY] = [x, y];
  }
}
function stop() {
  activePointer = null;
  buffer = [];
  clearInterval(sendTimer);
}
/** Ends the running stroke; also called from outside before the tools change the board. */
function finish() {
  if (activePointer === null) return;
  flush();
  stop();
}
function end(event: PointerEvent) {
  if (event.pointerId === activePointer) finish();
}
defineExpose({ finish });

onMounted(() => {
  resizeObserver = new ResizeObserver(paintSoon);
  resizeObserver.observe(canvas.value!);
  paint();
});
watch(() => props.version, paintSoon);
watch(() => props.generation, stop);
onBeforeUnmount(() => {
  stop();
  cancelAnimationFrame(frame);
  resizeObserver?.disconnect();
});
</script>
<template>
  <canvas
    ref="canvas"
    class="board"
    :class="{ 'board--drawable': draw }"
    role="img"
    :aria-label="label"
    data-testid="pinselblitz-board"
    @pointerdown="start"
    @pointermove="move"
    @pointerup="end"
    @pointercancel="end"
    @lostpointercapture="end"
  />
</template>

<style scoped>
.board {
  display: block;
  /* By default this leaves room for the header above and the controls below. */
  width: var(--board-width, min(100%, calc((100dvh - 24rem) * 4 / 3)));
  min-width: min(16rem, 100%);
  margin-inline: auto;
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-md, 0.5rem);
}
.board--drawable {
  touch-action: none;
  cursor: crosshair;
}
</style>
