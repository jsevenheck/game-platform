<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Stroke } from '@shared/types';
import { MAX_COORDINATE } from '@shared/constants';
import { compactPath, hasRoomFor } from '@shared/drawing';
import { paintDrawing } from '../utils/paint';

/** Raw pointer samples (x and y count separately) before the running stroke is simplified. */
const RAW_LIMIT = 4_000;

const props = defineProps<{
  strokes: Stroke[];
  color: number;
  brush: number;
  disabled: boolean;
  label: string;
}>();
const emit = defineEmits<{ stroke: [stroke: Stroke]; full: [] }>();
const canvas = ref<HTMLCanvasElement | null>(null);
let path: number[] = [];
let activePointer: number | null = null;
let frame = 0;
let resizeObserver: ResizeObserver | undefined;

function paint() {
  if (!canvas.value) return;
  const running = path.length ? [{ color: props.color, brush: props.brush, points: path }] : [];
  paintDrawing(canvas.value, [...props.strokes, ...running]);
}
function paintSoon() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(paint);
}

function addPoint(event: PointerEvent) {
  const bounds = canvas.value!.getBoundingClientRect();
  const clamp = (value: number) => Math.round(Math.max(0, Math.min(1, value)) * MAX_COORDINATE);
  path.push(
    clamp((event.clientX - bounds.left) / bounds.width),
    clamp((event.clientY - bounds.top) / bounds.height)
  );
}
function start(event: PointerEvent) {
  if (props.disabled || activePointer !== null || event.button !== 0) return;
  if (!hasRoomFor(props.strokes, 1)) {
    emit('full');
    return;
  }
  activePointer = event.pointerId;
  canvas.value!.setPointerCapture(event.pointerId);
  path = [];
  addPoint(event);
  paintSoon();
}
function move(event: PointerEvent) {
  if (event.pointerId !== activePointer) return;
  const samples = event.getCoalescedEvents?.() ?? [];
  for (const sample of samples.length ? samples : [event]) addPoint(sample);
  if (path.length > RAW_LIMIT) path = compactPath(path);
  paintSoon();
}
/** Ends the running stroke. Also called from outside when the time is up. */
function finish() {
  if (activePointer === null) return;
  activePointer = null;
  const points = compactPath(path);
  path = [];
  if (hasRoomFor(props.strokes, points.length / 2))
    emit('stroke', { color: props.color, brush: props.brush, points });
  else emit('full');
  paintSoon();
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
watch(() => props.strokes, paintSoon);
onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  resizeObserver?.disconnect();
});
</script>
<template>
  <canvas
    ref="canvas"
    class="board"
    :class="{ 'board--disabled': disabled }"
    role="img"
    :aria-label="label"
    data-testid="krakelpost-board"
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
  /* By default this leaves room for the task above and the tools below. */
  width: var(--board-width, min(100%, calc((100dvh - 24rem) * 4 / 3)));
  min-width: min(16rem, 100%);
  margin-inline: auto;
  aspect-ratio: 4 / 3;
  touch-action: none;
  border-radius: var(--radius-md, 0.5rem);
  cursor: crosshair;
}
.board--disabled {
  cursor: not-allowed;
  opacity: 0.7;
}
</style>
