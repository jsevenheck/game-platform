<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GameMode, PlayerView } from '@shared/types';
import SettingStepper from '@platform/components/SettingStepper.vue';
import {
  MAX_TOTAL_ROUNDS,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
  POINTS_KNEW_ANSWER,
  POINTS_PER_FOOLED_PLAYER,
  POINTS_TRUTH_VOTE,
} from '@shared/constants';

const props = defineProps<{
  players: PlayerView[];
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
  totalRounds: number;
  mode: GameMode;
}>();
const { t } = useI18n();
const emit = defineEmits<{ start: []; updateSettings: [totalRounds: number, mode: GameMode] }>();
const MODES: GameMode[] = ['words', 'numbers'];
const connected = computed(() => props.players.filter((player) => player.connected).length);
</script>
<template>
  <section class="ui-panel" data-testid="bluff-quiz-lobby" aria-labelledby="bluff-quiz-lobby-title">
    <h2 id="bluff-quiz-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('bluff-quiz.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('bluff-quiz.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>
        {{
          t(mode === 'numbers' ? 'bluff-quiz.lobby.ruleWriteNumbers' : 'bluff-quiz.lobby.ruleWrite')
        }}
      </li>
      <li>{{ t('bluff-quiz.lobby.ruleVote') }}</li>
      <li>
        {{
          t('bluff-quiz.lobby.ruleScore', {
            truth: POINTS_TRUTH_VOTE,
            fooled: POINTS_PER_FOOLED_PLAYER,
          })
        }}
      </li>
      <li>{{ t('bluff-quiz.lobby.ruleKnew', { knew: POINTS_KNEW_ANSWER }) }}</li>
    </ol>
    <ul class="ui-player-list mt-5" :aria-label="t('bluff-quiz.lobby.players')">
      <li v-for="player in players" :key="player.id" class="ui-player-item">
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span>{{ player.name }}</span>
        <span v-if="player.isHost" class="ui-badge">{{ t('bluff-quiz.lobby.host') }}</span>
        <span v-if="!player.connected" class="ui-badge">{{
          t('bluff-quiz.lobby.disconnected')
        }}</span>
      </li>
    </ul>
    <p class="mt-3 text-muted-foreground" aria-live="polite">
      {{ t('bluff-quiz.lobby.summary', { connected, total: players.length, min: MIN_PLAYERS }) }}
    </p>
    <template v-if="isHost">
      <SettingStepper
        class="mt-4"
        :label="t('bluff-quiz.lobby.rounds')"
        :value="totalRounds"
        :min="MIN_TOTAL_ROUNDS"
        :max="MAX_TOTAL_ROUNDS"
        :disabled="settingsPending"
        test-id="bluff-quiz-rounds"
        @change="emit('updateSettings', $event, mode)"
      />
      <fieldset class="mt-4 min-w-0" :disabled="settingsPending">
        <legend class="ui-section-label">{{ t('bluff-quiz.lobby.mode') }}</legend>
        <div class="modes mt-2">
          <button
            v-for="option in MODES"
            :key="option"
            class="mode"
            :class="{ 'mode--active': option === mode }"
            type="button"
            :aria-pressed="option === mode"
            :data-testid="`bluff-quiz-mode-${option}`"
            @click="option !== mode && emit('updateSettings', totalRounds, option)"
          >
            <strong>{{ t(`bluff-quiz.mode.${option}`) }}</strong>
            <span class="text-sm text-muted-foreground">{{
              t(`bluff-quiz.mode.${option}Text`)
            }}</span>
          </button>
        </div>
      </fieldset>
      <button
        class="ui-btn-primary ui-btn-lg mt-4"
        type="button"
        data-testid="bluff-quiz-start"
        :disabled="!canStart || pending || settingsPending"
        @click="emit('start')"
      >
        {{ pending ? t('bluff-quiz.lobby.starting') : t('bluff-quiz.lobby.start') }}
      </button>
      <p v-if="!canStart" class="mt-2 text-sm text-muted-foreground">
        {{ t('bluff-quiz.lobby.needPlayers') }}
      </p>
    </template>
    <template v-else>
      <p class="mt-4" data-testid="bluff-quiz-mode">
        <strong>{{ t(`bluff-quiz.mode.${mode}`) }}</strong> ·
        {{ t(`bluff-quiz.mode.${mode}Text`) }}
      </p>
      <p class="mt-4 text-muted-foreground" role="status">
        {{ t('bluff-quiz.lobby.waitingForHost') }}
      </p>
    </template>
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
  color: var(--color-bluff-quiz);
  font-weight: 700;
}
.modes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: 0.625rem;
}
.mode {
  display: grid;
  gap: 0.125rem;
  min-width: 0;
  padding: 0.75rem min(1rem, 16px);
  overflow-wrap: anywhere;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
  text-align: left;
  cursor: pointer;
}
.mode:focus-visible {
  outline: 2px solid var(--color-bluff-quiz);
  outline-offset: 2px;
}
.mode--active {
  border-color: var(--color-bluff-quiz);
  background: var(--color-bluff-quiz-muted);
}
</style>
