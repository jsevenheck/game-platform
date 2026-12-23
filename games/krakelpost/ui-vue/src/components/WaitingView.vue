<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { useCountdown } from '../composables/useCountdown';
import StepHeader from './StepHeader.vue';

const props = defineProps<{ room: RoomView; deadlineAt: number | null }>();
const { t } = useI18n();
const secondsLeft = useCountdown(() => props.deadlineAt);
const missing = computed(() =>
  props.room.players
    .filter((player) => !player.isDone && player.connected)
    .map((player) => player.name)
    .join(', ')
);
</script>
<template>
  <section
    class="ui-panel"
    data-testid="krakelpost-waiting"
    aria-labelledby="krakelpost-waiting-title"
  >
    <StepHeader :step="room.step" :total-steps="room.totalSteps" :seconds-left="secondsLeft" />
    <div class="py-6 text-center">
      <h2
        id="krakelpost-waiting-title"
        class="text-xl font-semibold"
        data-phase-focus
        tabindex="-1"
      >
        {{ t(room.isSpectator ? 'krakelpost.waiting.spectator' : 'krakelpost.waiting.title') }}
      </h2>
      <p class="mt-2 text-muted-foreground" aria-live="polite">
        {{
          missing
            ? t('krakelpost.waiting.waitingFor', { names: missing })
            : t('krakelpost.waiting.almost')
        }}
      </p>
    </div>
  </section>
</template>
