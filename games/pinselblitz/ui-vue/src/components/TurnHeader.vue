<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';

const props = defineProps<{ room: RoomView; secondsLeft: number | null; totalSeconds: number }>();
const { t } = useI18n();
const isLow = computed(() => props.secondsLeft !== null && props.secondsLeft <= 10);
const share = computed(() =>
  props.secondsLeft === null ? 0 : Math.min(100, (props.secondsLeft / props.totalSeconds) * 100)
);
</script>
<template>
  <div>
    <div class="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
      <span class="text-muted-foreground">
        {{ t('pinselblitz.progress', { turn: room.currentTurn, total: room.totalTurns }) }}
      </span>
      <strong
        v-if="secondsLeft !== null"
        class="time tabular-nums"
        :class="{ 'time--low': isLow }"
        role="timer"
        :aria-label="t('pinselblitz.timeLeft', { n: secondsLeft })"
        data-testid="pinselblitz-time"
        >{{ t('pinselblitz.seconds', { n: secondsLeft }) }}</strong
      >
    </div>
    <div class="ui-progress-track mt-1" aria-hidden="true">
      <div class="fill" :class="{ 'fill--low': isLow }" :style="{ width: `${share}%` }" />
    </div>
  </div>
</template>

<style scoped>
.time {
  font-size: 1.125rem;
}
.time--low {
  color: var(--color-warning);
}
.fill {
  height: 100%;
  border-radius: inherit;
  background: var(--color-pinselblitz);
  transition: width 250ms linear;
}
.fill--low {
  background: var(--color-warning);
}
@media (prefers-reduced-motion: reduce) {
  .fill {
    transition: none;
  }
}
</style>
