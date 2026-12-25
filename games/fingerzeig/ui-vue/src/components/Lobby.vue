<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlayerView } from '@shared/types';
import SettingStepper from '@platform/components/SettingStepper.vue';
import { MAX_TOTAL_ROUNDS, MIN_PLAYERS, MIN_TOTAL_ROUNDS } from '@shared/constants';

const props = defineProps<{
  players: PlayerView[];
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
  totalRounds: number;
}>();
const { t } = useI18n();
const emit = defineEmits<{ start: []; updateSettings: [totalRounds: number] }>();
const connected = computed(() => props.players.filter((player) => player.connected).length);
</script>
<template>
  <section class="ui-panel" data-testid="fingerzeig-lobby" aria-labelledby="fingerzeig-lobby-title">
    <h2 id="fingerzeig-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('fingerzeig.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('fingerzeig.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>{{ t('fingerzeig.lobby.ruleVote') }}</li>
      <li>{{ t('fingerzeig.lobby.ruleScore') }}</li>
      <li>{{ t('fingerzeig.lobby.ruleReveal') }}</li>
    </ol>
    <ul class="ui-player-list mt-5" :aria-label="t('fingerzeig.lobby.players')">
      <li v-for="player in players" :key="player.id" class="ui-player-item">
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span>{{ player.name }}</span>
        <span v-if="player.isHost" class="ui-badge">{{ t('fingerzeig.lobby.host') }}</span>
        <span v-if="!player.connected" class="ui-badge">{{
          t('fingerzeig.lobby.disconnected')
        }}</span>
      </li>
    </ul>
    <p class="mt-3 text-muted-foreground" aria-live="polite">
      {{ t('fingerzeig.lobby.summary', { connected, total: players.length, min: MIN_PLAYERS }) }}
    </p>
    <template v-if="isHost">
      <SettingStepper
        class="mt-4"
        :label="t('fingerzeig.lobby.rounds')"
        :value="totalRounds"
        :min="MIN_TOTAL_ROUNDS"
        :max="MAX_TOTAL_ROUNDS"
        :disabled="settingsPending"
        test-id="fingerzeig-rounds"
        @change="emit('updateSettings', $event)"
      />
      <button
        class="ui-btn-primary ui-btn-lg mt-4"
        type="button"
        data-testid="fingerzeig-start"
        :disabled="!canStart || pending || settingsPending"
        @click="emit('start')"
      >
        {{ pending ? t('fingerzeig.lobby.starting') : t('fingerzeig.lobby.start') }}
      </button>
      <p v-if="!canStart" class="mt-2 text-sm text-muted-foreground">
        {{ t('fingerzeig.lobby.needPlayers') }}
      </p>
    </template>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('fingerzeig.lobby.waitingForHost') }}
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
  color: var(--color-fingerzeig);
  font-weight: 700;
}
</style>
