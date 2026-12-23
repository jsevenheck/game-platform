<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView, Stroke } from '@shared/types';
import { BRUSHES, COLORS, ERASER } from '@shared/constants';
import { useCountdown } from '../composables/useCountdown';
import { useDraft } from '../composables/useDraft';
import DrawingBoard from './DrawingBoard.vue';
import StepHeader from './StepHeader.vue';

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

const props = defineProps<{
  room: RoomView;
  deadlineAt: number | null;
  draftId: string;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ submit: [strokes: Stroke[], automatic: boolean] }>();
const strokes = useDraft<Stroke[]>(props.draftId, []);
/** Earlier states, so clearing the sheet can be undone as well. */
const history = shallowRef<Stroke[][]>(
  strokes.value.map((_, index) => strokes.value.slice(0, index))
);
const color = ref(1);
const brush = ref(1);
const isFull = ref(false);
const board = ref<InstanceType<typeof DrawingBoard> | null>(null);

const prompt = computed(() => (props.room.task?.kind === 'draw' ? props.room.task.text : ''));

function change(next: Stroke[]) {
  history.value = [...history.value, strokes.value];
  strokes.value = next;
  isFull.value = false;
}
function undo() {
  const previous = history.value[history.value.length - 1];
  if (previous) strokes.value = previous;
  history.value = history.value.slice(0, -1);
  isFull.value = false;
}
function submit(automatic: boolean) {
  board.value?.finish();
  if (strokes.value.length && !props.pending) emit('submit', strokes.value, automatic);
}
const secondsLeft = useCountdown(
  () => props.deadlineAt,
  () => submit(true)
);
</script>
<template>
  <section class="ui-panel" data-testid="krakelpost-draw" aria-labelledby="krakelpost-draw-title">
    <StepHeader :step="room.step" :total-steps="room.totalSteps" :seconds-left="secondsLeft" />
    <p class="ui-section-label mt-2">{{ t('krakelpost.draw.label') }}</p>
    <h2
      id="krakelpost-draw-title"
      class="prompt font-semibold"
      data-phase-focus
      tabindex="-1"
      data-testid="krakelpost-prompt"
    >
      {{ prompt }}
    </h2>
    <div class="workspace mt-3">
      <DrawingBoard
        ref="board"
        :strokes="strokes"
        :color="color"
        :brush="brush"
        :disabled="pending"
        :label="t('krakelpost.draw.board')"
        @stroke="change([...strokes, $event])"
        @full="isFull = true"
      />
      <div class="controls">
        <p v-if="isFull" class="text-sm text-warning" role="status">
          {{ t('krakelpost.draw.full') }}
        </p>
        <fieldset class="colors" :disabled="pending">
          <legend class="sr-only">{{ t('krakelpost.draw.colors') }}</legend>
          <label
            v-for="(hex, index) in COLORS"
            :key="hex"
            class="color"
            :style="{ backgroundColor: hex }"
            :title="t(`krakelpost.colors.${COLOR_NAMES[index]}`)"
          >
            <input
              v-model="color"
              class="sr-only"
              type="radio"
              name="krakelpost-color"
              :value="index"
              :aria-label="t(`krakelpost.colors.${COLOR_NAMES[index]}`)"
            />
            <svg v-if="index === ERASER" viewBox="0 0 24 24" class="eraser" aria-hidden="true">
              <path d="M4 15 13 6a2 2 0 0 1 3 0l3 3a2 2 0 0 1 0 3l-7 7H8z M9 10l6 6 M8 19h12" />
            </svg>
          </label>
        </fieldset>
        <div class="tools">
          <fieldset class="brushes" :disabled="pending">
            <legend class="sr-only">{{ t('krakelpost.draw.brushes') }}</legend>
            <label
              v-for="(size, index) in BRUSHES"
              :key="size"
              class="brush"
              :title="t(`krakelpost.brushes.${BRUSH_NAMES[index]}`)"
            >
              <input
                v-model="brush"
                class="sr-only"
                type="radio"
                name="krakelpost-brush"
                :value="index"
                :aria-label="t(`krakelpost.brushes.${BRUSH_NAMES[index]}`)"
              />
              <span class="dot" :style="{ width: `${size / 2 + 3}px` }" aria-hidden="true" />
            </label>
          </fieldset>
          <button
            class="ui-btn-secondary"
            type="button"
            :disabled="pending || !history.length"
            data-testid="krakelpost-undo"
            @click="undo"
          >
            {{ t('krakelpost.draw.undo') }}
          </button>
          <button
            class="ui-btn-secondary"
            type="button"
            :disabled="pending || !strokes.length"
            data-testid="krakelpost-clear"
            @click="change([])"
          >
            {{ t('krakelpost.draw.clear') }}
          </button>
          <button
            class="ui-btn-primary submit"
            type="button"
            :disabled="pending || !strokes.length"
            data-testid="krakelpost-draw-submit"
            @click="submit(false)"
          >
            {{ pending ? t('krakelpost.saving') : t('krakelpost.submit') }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped>
fieldset {
  min-width: 0;
}
.prompt {
  font-size: 1.25rem;
  line-height: 1.3;
}
.workspace,
.controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  min-width: 0;
}
/* A phone held sideways: the tools move next to the board, so both stay in view. */
@media (orientation: landscape) and (max-height: 32rem) {
  .workspace {
    --board-width: min(100%, calc((100dvh - 3rem) * 4 / 3));
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: start;
  }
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
  outline: 3px solid var(--color-krakelpost);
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
.tools {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}
.brushes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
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
.submit {
  flex: 1 1 10rem;
}
</style>
