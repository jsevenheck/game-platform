<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ step: number; totalSteps: number; secondsLeft: number | null }>();
const { t } = useI18n();
const isUrgent = computed(() => props.secondsLeft !== null && props.secondsLeft <= 10);
const clock = computed(() => {
  const seconds = props.secondsLeft ?? 0;
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});
</script>
<template>
  <div class="header">
    <p class="text-sm text-muted-foreground">
      {{ t('krakelpost.progress', { step: step + 1, total: totalSteps }) }}
    </p>
    <p
      v-if="secondsLeft !== null"
      class="clock"
      :class="{ 'clock--urgent': isUrgent }"
      role="timer"
      :aria-label="t('krakelpost.timeLeft', { time: clock })"
      data-testid="krakelpost-clock"
    >
      {{ clock }}
    </p>
    <!-- Announced once instead of every second. -->
    <span class="sr-only" aria-live="polite">{{ isUrgent ? t('krakelpost.hurry') : '' }}</span>
  </div>
</template>

<style scoped>
.header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.clock {
  flex: none;
  white-space: nowrap;
  padding: 0.125rem 0.75rem;
  border-radius: 999px;
  background: var(--color-krakelpost-muted);
  color: var(--color-krakelpost);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.clock--urgent {
  background: var(--color-danger-muted);
  color: var(--color-danger);
}
</style>
