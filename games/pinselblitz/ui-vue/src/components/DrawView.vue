<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Board, BoardOp, RoomView } from '@shared/types';
import { useCountdown } from '../composables/useCountdown';
import DrawingBoard from './DrawingBoard.vue';
import DrawTools from './DrawTools.vue';
import GuessList from './GuessList.vue';
import TurnHeader from './TurnHeader.vue';

const props = defineProps<{
  room: RoomView;
  board: Board;
  version: number;
  generation: number;
  boardFull: boolean;
  deadlineAt: number | null;
}>();
const emit = defineEmits<{ op: [op: BoardOp] }>();
const { t } = useI18n();
const color = ref(1);
const brush = ref(1);
const canvas = ref<InstanceType<typeof DrawingBoard> | null>(null);
const secondsLeft = useCountdown(() => props.deadlineAt);
/** The board changes in place, so its state has to be read again with every version. */
const tools = computed(() => {
  void props.version;
  const { strokes, cleared } = props.board;
  return { canUndo: strokes.length + cleared.length > 0, canClear: strokes.length > 0 };
});
const solved = computed(() => props.room.players.filter((player) => player.solved).length);

function useTool(type: 'undo' | 'clear') {
  canvas.value?.finish();
  emit('op', { type });
}
</script>
<template>
  <section class="ui-panel" data-testid="pinselblitz-draw" aria-labelledby="pinselblitz-draw-title">
    <TurnHeader :room="room" :seconds-left="secondsLeft" :total-seconds="room.drawSeconds" />
    <h2 id="pinselblitz-draw-title" class="word mt-2" data-phase-focus tabindex="-1">
      <span class="text-base font-normal text-muted-foreground">{{
        t('pinselblitz.draw.title')
      }}</span>
      <span data-testid="pinselblitz-word">{{ room.me.word }}</span>
    </h2>
    <div class="workspace mt-3">
      <DrawingBoard
        ref="canvas"
        :board="board"
        :version="version"
        :generation="generation"
        :color="color"
        :brush="brush"
        :label="t('pinselblitz.draw.board')"
        drawable
        @op="emit('op', $event)"
      />
      <div class="side">
        <p v-if="boardFull" class="text-sm text-warning" role="status">
          {{ t('pinselblitz.draw.full') }}
        </p>
        <DrawTools
          v-model:color="color"
          v-model:brush="brush"
          :can-undo="tools.canUndo"
          :can-clear="tools.canClear"
          @undo="useTool('undo')"
          @clear="useTool('clear')"
        />
        <p class="text-sm text-muted-foreground" aria-live="polite">
          {{ t('pinselblitz.draw.solved', { count: solved, total: room.players.length - 1 }) }}
        </p>
        <GuessList :room="room" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.word {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.75rem;
  font-size: 1.5rem;
  font-weight: 700;
  outline: none;
}
.workspace,
.side {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  min-width: 0;
}
/* The tools move next to the board when there is room, so everything stays in view. */
@media (orientation: landscape) and (max-height: 32rem), (min-width: 64rem) {
  .workspace {
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: start;
  }
}
@media (orientation: landscape) and (max-height: 32rem) {
  .workspace {
    --board-width: min(100%, calc((100dvh - 3rem) * 4 / 3));
  }
}
</style>
