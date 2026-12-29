<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { BRUSHES, COLORS, ERASER } from '@shared/constants';

const COLOR_NAMES = [
  'eraser',
  'black',
  'grey',
  'brown',
  'skin',
  'red',
  'orange',
  'yellow',
  'green',
  'lightBlue',
  'blue',
  'purple',
] as const;
const BRUSH_NAMES = ['thin', 'medium', 'thick'] as const;

defineProps<{ canUndo: boolean; canClear: boolean }>();
const emit = defineEmits<{ undo: []; clear: [] }>();
const color = defineModel<number>('color', { required: true });
const brush = defineModel<number>('brush', { required: true });
const { t } = useI18n();
</script>
<template>
  <div class="controls">
    <fieldset class="colors">
      <legend class="sr-only">{{ t('pinselblitz.draw.colors') }}</legend>
      <label
        v-for="(hex, index) in COLORS"
        :key="hex"
        class="color"
        :style="{ backgroundColor: hex }"
        :title="t(`pinselblitz.colors.${COLOR_NAMES[index]}`)"
      >
        <input
          v-model="color"
          class="sr-only"
          type="radio"
          name="pinselblitz-color"
          :value="index"
          :aria-label="t(`pinselblitz.colors.${COLOR_NAMES[index]}`)"
        />
        <svg v-if="index === ERASER" viewBox="0 0 24 24" class="eraser" aria-hidden="true">
          <path d="M4 15 13 6a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-7 7H8z M9 10l6 6 M8 19h12" />
        </svg>
      </label>
    </fieldset>
    <div class="tools">
      <fieldset class="brushes">
        <legend class="sr-only">{{ t('pinselblitz.draw.brushes') }}</legend>
        <label
          v-for="(size, index) in BRUSHES"
          :key="size"
          class="brush"
          :title="t(`pinselblitz.brushes.${BRUSH_NAMES[index]}`)"
        >
          <input
            v-model="brush"
            class="sr-only"
            type="radio"
            name="pinselblitz-brush"
            :value="index"
            :aria-label="t(`pinselblitz.brushes.${BRUSH_NAMES[index]}`)"
          />
          <span class="dot" :style="{ width: `${size / 2 + 3}px` }" aria-hidden="true" />
        </label>
      </fieldset>
      <div class="actions">
        <button
          class="ui-btn-secondary tool"
          type="button"
          :disabled="!canUndo"
          data-testid="pinselblitz-undo"
          @click="emit('undo')"
        >
          {{ t('pinselblitz.draw.undo') }}
        </button>
        <button
          class="ui-btn-secondary tool"
          type="button"
          :disabled="!canClear"
          data-testid="pinselblitz-clear"
          @click="emit('clear')"
        >
          {{ t('pinselblitz.draw.clear') }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
fieldset {
  min-width: 0;
}
.controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  min-width: 0;
}
.colors {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(2.5rem, 1fr));
  gap: 0.5rem;
}
.color,
.brush {
  position: relative;
  display: grid;
  place-items: center;
  height: 2.5rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  cursor: pointer;
}
.color:has(:checked),
.brush:has(:checked) {
  outline: 3px solid var(--color-pinselblitz);
  outline-offset: 2px;
}
.color:has(:focus-visible),
.brush:has(:focus-visible) {
  outline: 3px solid var(--color-foreground);
  outline-offset: 2px;
}
.eraser {
  width: 1.5rem;
  fill: none;
  stroke: #1f2937;
  stroke-width: 1.75;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.tools,
.brushes,
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.actions {
  flex: 1 1 14rem;
}
.brush {
  width: 2.75rem;
  background: var(--color-card);
}
.dot {
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--color-foreground);
}
.tool {
  flex: 1 1 auto;
  min-height: 2.75rem;
  padding: 0.25rem 0.75rem;
}
</style>
