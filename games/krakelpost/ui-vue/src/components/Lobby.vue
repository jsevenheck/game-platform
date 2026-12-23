<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlayerView, Settings } from '@shared/types';
import SettingStepper from '@platform/components/SettingStepper.vue';
import {
  DRAW_SECONDS_STEP,
  MAX_CHAIN_LENGTH,
  MAX_DRAW_SECONDS,
  MIN_CHAIN_LENGTH,
  MIN_DRAW_SECONDS,
  MIN_PLAYERS,
  TEXT_SECONDS,
} from '@shared/constants';

const props = defineProps<{
  players: PlayerView[];
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
  settings: Settings;
}>();
const { t } = useI18n();
const emit = defineEmits<{ start: []; updateSettings: [settings: Settings] }>();
const connected = computed(() => props.players.filter((player) => player.connected).length);
const sheets = computed(() =>
  Math.min(props.settings.chainLength, Math.max(connected.value, MIN_PLAYERS))
);
/** Upper bound without the reveal: every second sheet is a drawing. */
const minutes = computed(() => {
  const drawings = Math.floor(sheets.value / 2);
  const seconds = (sheets.value - drawings) * TEXT_SECONDS + drawings * props.settings.drawSeconds;
  return Math.ceil(seconds / 60);
});
</script>
<template>
  <section class="ui-panel" data-testid="krakelpost-lobby" aria-labelledby="krakelpost-lobby-title">
    <h2 id="krakelpost-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('krakelpost.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('krakelpost.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>{{ t('krakelpost.lobby.ruleWrite') }}</li>
      <li>{{ t('krakelpost.lobby.ruleDraw') }}</li>
      <li>{{ t('krakelpost.lobby.ruleDescribe') }}</li>
      <li>{{ t('krakelpost.lobby.ruleReveal') }}</li>
    </ol>
    <ul class="ui-player-list mt-5" :aria-label="t('krakelpost.lobby.players')">
      <li v-for="player in players" :key="player.id" class="ui-player-item">
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span>{{ player.name }}</span>
        <span v-if="player.isHost" class="ui-badge">{{ t('krakelpost.lobby.host') }}</span>
        <span v-if="!player.connected" class="ui-badge">{{
          t('krakelpost.lobby.disconnected')
        }}</span>
      </li>
    </ul>
    <p class="mt-3 text-muted-foreground" aria-live="polite">
      {{ t('krakelpost.lobby.summary', { connected, total: players.length, min: MIN_PLAYERS }) }}
    </p>
    <template v-if="isHost">
      <SettingStepper
        class="mt-4"
        :label="t('krakelpost.lobby.chainLength')"
        :value="settings.chainLength"
        :min="MIN_CHAIN_LENGTH"
        :max="MAX_CHAIN_LENGTH"
        :disabled="settingsPending"
        align-label
        test-id="krakelpost-chain-length"
        @change="emit('updateSettings', { ...settings, chainLength: $event })"
      />
      <SettingStepper
        class="mt-3"
        :label="t('krakelpost.lobby.drawSeconds')"
        :value="settings.drawSeconds"
        :min="MIN_DRAW_SECONDS"
        :max="MAX_DRAW_SECONDS"
        :step="DRAW_SECONDS_STEP"
        :disabled="settingsPending"
        align-label
        test-id="krakelpost-draw-seconds"
        :format="(value) => t('krakelpost.lobby.seconds', { value })"
        @change="emit('updateSettings', { ...settings, drawSeconds: $event })"
      />
      <p class="mt-3 text-sm text-muted-foreground" data-testid="krakelpost-estimate">
        {{ t('krakelpost.lobby.estimate', { sheets, minutes }) }}
      </p>
      <button
        class="ui-btn-primary ui-btn-lg mt-4"
        type="button"
        data-testid="krakelpost-start"
        :disabled="!canStart || pending || settingsPending"
        @click="emit('start')"
      >
        {{ pending ? t('krakelpost.lobby.starting') : t('krakelpost.lobby.start') }}
      </button>
      <p v-if="!canStart" class="mt-2 text-sm text-muted-foreground">
        {{ t('krakelpost.lobby.needPlayers') }}
      </p>
    </template>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('krakelpost.lobby.waitingForHost') }}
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
  color: var(--color-krakelpost);
  font-weight: 700;
}
</style>
