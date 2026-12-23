<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import type { Stroke } from '@shared/types';
import { paintDrawing } from '../utils/paint';

const props = defineProps<{ strokes: Stroke[]; label: string }>();
const canvas = ref<HTMLCanvasElement | null>(null);
let resizeObserver: ResizeObserver | undefined;

function paint() {
  if (canvas.value) paintDrawing(canvas.value, props.strokes);
}
onMounted(() => {
  resizeObserver = new ResizeObserver(paint);
  resizeObserver.observe(canvas.value!);
  paint();
});
watch(() => props.strokes, paint);
onBeforeUnmount(() => resizeObserver?.disconnect());
</script>
<template>
  <canvas ref="canvas" class="drawing" role="img" :aria-label="label" />
</template>

<style scoped>
.drawing {
  display: block;
  width: min(100%, 36rem, calc(60dvh * 4 / 3));
  margin-inline: auto;
  aspect-ratio: 4 / 3;
  border-radius: var(--radius-md, 0.5rem);
}
</style>
