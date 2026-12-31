<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import SettingStepper from '@platform/components/SettingStepper.vue';
import type { RoomView } from '@shared/types';
import {
  CHOOSE_SECONDS,
  DRAW_SECONDS_STEP,
  MAX_DRAW_SECONDS,
  MAX_PASSES,
  MIN_DRAW_SECONDS,
  MIN_PASSES,
  MIN_PLAYERS,
  REVEAL_SECONDS,
} from '@shared/constants';

const props = defineProps<{
  room: RoomView;
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{
  start: [];
  updateSettings: [settings: { passes: number; drawSeconds: number }];
}>();

const connected = computed(() => props.room.players.filter((player) => player.connected).length);
const turns = computed(() => props.room.passes * props.room.players.length);
const minutes = computed(() =>
  Math.ceil((turns.value * (props.room.drawSeconds + CHOOSE_SECONDS + REVEAL_SECONDS)) / 60)
);

function change(settings: Partial<{ passes: number; drawSeconds: number }>) {
  emit('updateSettings', {
    passes: props.room.passes,
    drawSeconds: props.room.drawSeconds,
    ...settings,
  });
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="pinselblitz-lobby"
    aria-labelledby="pinselblitz-lobby-title"
  >
    <h2 id="pinselblitz-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('pinselblitz.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('pinselblitz.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>{{ t('pinselblitz.lobby.ruleDraw') }}</li>
      <li>{{ t('pinselblitz.lobby.ruleGuess') }}</li>
      <li>{{ t('pinselblitz.lobby.ruleScore') }}</li>
    </ol>
    <fieldset v-if="isHost" class="mt-5 grid gap-3" :disabled="settingsPending">
      <SettingStepper
        :label="t('pinselblitz.lobby.passes')"
        :value="room.passes"
        :min="MIN_PASSES"
        :max="MAX_PASSES"
        :disabled="settingsPending"
        test-id="pinselblitz-passes"
        @change="change({ passes: $event })"
      />
      <SettingStepper
        :label="t('pinselblitz.lobby.drawSeconds')"
        :value="room.drawSeconds"
        :min="MIN_DRAW_SECONDS"
        :max="MAX_DRAW_SECONDS"
        :step="DRAW_SECONDS_STEP"
        :disabled="settingsPending"
        :format="(n) => t('pinselblitz.seconds', { n })"
        test-id="pinselblitz-seconds"
        @change="change({ drawSeconds: $event })"
      />
    </fieldset>
    <p class="mt-4" data-testid="pinselblitz-settings">
      {{ t('pinselblitz.lobby.duration', { turns, seconds: room.drawSeconds, minutes }) }}
    </p>
    <ul class="ui-player-list mt-5" :aria-label="t('pinselblitz.lobby.players')">
      <li v-for="player in room.players" :key="player.id" class="ui-player-item">
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span class="min-w-0 wrap-anywhere">{{ player.name }}</span>
        <span v-if="player.isHost" class="ui-badge">{{ t('pinselblitz.lobby.host') }}</span>
        <span v-if="!player.connected" class="ui-badge">{{
          t('pinselblitz.lobby.disconnected')
        }}</span>
      </li>
    </ul>
    <p class="mt-3 text-muted-foreground" aria-live="polite">
      {{
        t('pinselblitz.lobby.summary', { connected, total: room.players.length, min: MIN_PLAYERS })
      }}
    </p>
    <button
      v-if="isHost"
      class="ui-btn-primary ui-btn-lg mt-4"
      type="button"
      data-testid="pinselblitz-start"
      :disabled="!canStart || pending || settingsPending"
      @click="emit('start')"
    >
      {{ t('pinselblitz.lobby.start') }}
    </button>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('pinselblitz.lobby.waitingForHost') }}
    </p>
  </section>
</template>

<style scoped>
.rules {
  display: grid;
  gap: 0.375rem;
  padding-left: 1.25rem;
  list-style: decimal;
}
.rules li::marker {
  color: var(--color-pinselblitz);
  font-weight: 700;
}
</style>
