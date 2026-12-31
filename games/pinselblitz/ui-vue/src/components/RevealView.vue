<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings, { type StandingEntry } from '@platform/components/ScoreStandings.vue';
import type { Board, RoomView } from '@shared/types';
import { useCountdown } from '../composables/useCountdown';
import DrawingBoard from './DrawingBoard.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  board: Board;
  version: number;
  generation: number;
  deadlineAt: number | null;
  pending: boolean;
}>();
const emit = defineEmits<{ next: [] }>();
const { t } = useI18n();
const secondsLeft = useCountdown(() => props.deadlineAt);
const drawer = computed(() =>
  props.room.players.find((player) => player.id === props.room.drawerId)
);
const isLast = computed(() => props.room.currentTurn >= props.room.totalTurns);
const standings = computed<StandingEntry[]>(() =>
  props.room.players.map(({ id, name, points, turnPoints }) => ({
    id,
    name,
    points,
    delta: turnPoints,
    note: id === props.room.drawerId ? t('pinselblitz.reveal.drew') : undefined,
  }))
);
const formatPoints = (count: number) =>
  t(count === 1 ? 'pinselblitz.point' : 'pinselblitz.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="pinselblitz-reveal"
    aria-labelledby="pinselblitz-reveal-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('pinselblitz.progress', { turn: room.currentTurn, total: room.totalTurns }) }} ·
      {{ t(`pinselblitz.reveal.reason.${room.endReason ?? 'time'}`) }}
    </p>
    <h2
      id="pinselblitz-reveal-title"
      class="mt-1 text-2xl font-semibold outline-none"
      data-phase-focus
      tabindex="-1"
    >
      {{ t('pinselblitz.reveal.title', { word: room.me.word ?? '' }) }}
    </h2>
    <DrawingBoard
      class="board mt-4"
      :board="board"
      :version="version"
      :generation="generation"
      :label="t('pinselblitz.reveal.board', { name: drawer?.name ?? '' })"
    />
    <ScoreStandings
      class="mt-5"
      :entries="standings"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="pinselblitz-standings"
    />
    <div class="mt-5 flex flex-wrap items-center gap-3">
      <button
        v-if="isHost"
        class="ui-btn-primary"
        type="button"
        :disabled="pending"
        data-testid="pinselblitz-next"
        @click="emit('next')"
      >
        {{ t(isLast ? 'pinselblitz.reveal.final' : 'pinselblitz.reveal.next') }}
      </button>
      <p class="text-sm text-muted-foreground">
        {{ t('pinselblitz.reveal.auto', { n: secondsLeft ?? 0 }) }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.board {
  --board-width: min(100%, 26rem);
}
</style>
