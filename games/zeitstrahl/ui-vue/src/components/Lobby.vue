<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlayerView } from '@shared/types';
import SettingStepper from '@platform/components/SettingStepper.vue';
import {
  ANSWER_SECONDS_OPTIONS,
  MAX_TOTAL_ROUNDS,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
} from '@shared/constants';

const props = defineProps<{
  players: PlayerView[];
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
  totalRounds: number;
  answerSeconds: number;
}>();
const { t } = useI18n();
const emit = defineEmits<{
  start: [];
  updateSettings: [totalRounds: number, answerSeconds: number];
}>();
/** The stepper walks through the options, so it works with their position. */
const timeIndex = computed(() =>
  ANSWER_SECONDS_OPTIONS.findIndex((option) => option === props.answerSeconds)
);
const formatTime = (index: number) =>
  ANSWER_SECONDS_OPTIONS[index]
    ? t('zeitstrahl.seconds', { n: ANSWER_SECONDS_OPTIONS[index] })
    : t('zeitstrahl.lobby.noLimit');
const connected = computed(() => props.players.filter((player) => player.connected).length);
</script>
<template>
  <section class="ui-panel" data-testid="zeitstrahl-lobby" aria-labelledby="zeitstrahl-lobby-title">
    <h2 id="zeitstrahl-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('zeitstrahl.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('zeitstrahl.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>{{ t('zeitstrahl.lobby.rulePlace') }}</li>
      <li>{{ t('zeitstrahl.lobby.ruleScore') }}</li>
      <li>{{ t('zeitstrahl.lobby.ruleReveal') }}</li>
    </ol>
    <ul class="ui-player-list mt-5" :aria-label="t('zeitstrahl.lobby.players')">
      <li v-for="player in players" :key="player.id" class="ui-player-item">
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span>{{ player.name }}</span>
        <span v-if="player.isHost" class="ui-badge">{{ t('zeitstrahl.lobby.host') }}</span>
        <span v-if="!player.connected" class="ui-badge">{{
          t('zeitstrahl.lobby.disconnected')
        }}</span>
      </li>
    </ul>
    <p class="mt-3 text-muted-foreground" aria-live="polite">
      {{ t('zeitstrahl.lobby.summary', { connected, total: players.length, min: MIN_PLAYERS }) }}
    </p>
    <template v-if="isHost">
      <SettingStepper
        class="mt-4"
        :label="t('zeitstrahl.lobby.rounds')"
        :value="totalRounds"
        :min="MIN_TOTAL_ROUNDS"
        :max="MAX_TOTAL_ROUNDS"
        :disabled="settingsPending"
        test-id="zeitstrahl-rounds"
        align-label
        @change="emit('updateSettings', $event, answerSeconds)"
      />
      <SettingStepper
        class="mt-3"
        :label="t('zeitstrahl.lobby.time')"
        :value="timeIndex"
        :min="0"
        :max="ANSWER_SECONDS_OPTIONS.length - 1"
        :disabled="settingsPending"
        :format="formatTime"
        align-label
        test-id="zeitstrahl-seconds"
        @change="emit('updateSettings', totalRounds, ANSWER_SECONDS_OPTIONS[$event]!)"
      />
      <button
        class="ui-btn-primary ui-btn-lg mt-4"
        type="button"
        data-testid="zeitstrahl-start"
        :disabled="!canStart || pending || settingsPending"
        @click="emit('start')"
      >
        {{ pending ? t('zeitstrahl.lobby.starting') : t('zeitstrahl.lobby.start') }}
      </button>
      <p v-if="!canStart" class="mt-2 text-sm text-muted-foreground">
        {{ t('zeitstrahl.lobby.needPlayers') }}
      </p>
    </template>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('zeitstrahl.lobby.waitingForHost') }}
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
  color: var(--color-zeitstrahl);
  font-weight: 700;
}
</style>
