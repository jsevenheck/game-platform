<script setup lang="ts">
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { GameMode, PlayerView } from '@shared/types';
import {
  MIN_DISCUSSION_DURATION_MS,
  MAX_DISCUSSION_DURATION_MS,
  DISCUSSION_DURATION_STEP_MS,
  MIN_TARGET_SCORE,
  MAX_TARGET_SCORE,
  MAX_INFILTRATOR_COUNT,
} from '@shared/constants';
import { useGameStore } from '../stores/game';

withDefaults(
  defineProps<{
    errorMessage?: string;
  }>(),
  {
    errorMessage: '',
  }
);

const { t } = useI18n();
const store = useGameStore();

const emit = defineEmits<{
  startGame: [];
  configureLobby: [
    config: {
      infiltratorCount: number;
      discussionDurationMs: number;
      targetScore: number;
      mode: GameMode;
    },
  ];
  submitWord: [word: string];
  kickPlayer: [playerId: string];
}>();

const isHost = computed(
  () => store.room?.players.find((p: PlayerView) => p.id === store.playerId)?.isHost ?? false
);

const connectedCount = computed(
  () => store.room?.players.filter((p: PlayerView) => p.connected).length ?? 0
);

const MIN_PLAYERS = 3;
const MODES: GameMode[] = ['classic', 'undercover'];

const newWord = ref('');
const mode = computed<GameMode>(() => store.room?.mode ?? 'classic');
const infiltratorCount = computed(() => store.room?.infiltratorCount ?? 1);
const discussionDurationMs = computed(
  () => store.room?.discussionDurationMs ?? MIN_DISCUSSION_DURATION_MS
);
const targetScore = computed(() => store.room?.targetScore ?? MIN_TARGET_SCORE);

function handleConfigChange(
  nextConfig?: Partial<{
    infiltratorCount: number;
    discussionDurationMs: number;
    targetScore: number;
    mode: GameMode;
  }>
) {
  emit('configureLobby', {
    infiltratorCount: nextConfig?.infiltratorCount ?? infiltratorCount.value,
    discussionDurationMs: nextConfig?.discussionDurationMs ?? discussionDurationMs.value,
    targetScore: nextConfig?.targetScore ?? targetScore.value,
    mode: nextConfig?.mode ?? mode.value,
  });
}

function handleSubmitWord() {
  const word = newWord.value.trim();
  if (!word) return;
  emit('submitWord', word);
  newWord.value = '';
}
</script>

<template>
  <div
    class="lobby flex flex-col items-center gap-6 px-[min(1rem,16px)] py-8 min-h-dvh bg-linear-to-br from-imposter-gradient-1 via-imposter-gradient-2 to-imposter-gradient-3"
  >
    <div class="w-full text-center">
      <h2 class="text-3xl font-black text-imposter">{{ t('imposter.lobby.title') }}</h2>
    </div>

    <div class="w-full max-w-85">
      <h3 class="text-muted text-sm mb-3">
        {{ t('imposter.lobby.players', { count: connectedCount }) }}
      </h3>
      <div
        v-for="player in store.room?.players"
        :key="player.id"
        class="flex flex-wrap items-center gap-2 px-3.5 py-2.5 bg-white/5 border border-white/8 rounded-md mb-2 transition-all"
        :class="{ 'opacity-40': !player.connected }"
      >
        <span class="min-w-0 flex-[1_1_5rem] wrap-anywhere text-foreground font-medium">{{
          player.name
        }}</span>
        <button
          v-if="isHost && player.id !== store.playerId"
          class="ui-badge min-h-9 min-w-14 justify-center bg-danger-muted text-danger cursor-pointer border-none hover:bg-danger/30"
          type="button"
          :aria-label="t('imposter.lobby.kickPlayer', { name: player.name })"
          @click="$emit('kickPlayer', player.id)"
        >
          {{ t('imposter.lobby.kick') }}
        </button>
        <span v-if="player.isHost" class="ui-badge bg-imposter text-white">{{
          t('imposter.common.host')
        }}</span>
        <span v-if="!player.connected" class="ui-badge bg-white/10 text-muted-foreground">{{
          t('imposter.common.offline')
        }}</span>
      </div>
    </div>

    <!-- Host controls -->
    <div v-if="isHost" class="flex flex-col items-center gap-6 w-full max-w-85">
      <div class="w-full p-[min(1.25rem,20px)] bg-white/4 border border-white/8 rounded-lg">
        <h3 class="text-foreground text-base mb-4">{{ t('imposter.lobby.settings') }}</h3>

        <fieldset class="mode-group mb-4">
          <legend class="text-muted text-sm font-medium mb-2">
            {{ t('imposter.lobby.mode') }}
          </legend>
          <button
            v-for="option in MODES"
            :key="option"
            class="mode"
            :class="{ 'mode--active': option === mode }"
            type="button"
            :aria-pressed="option === mode"
            :data-testid="`imposter-mode-${option}`"
            @click="option !== mode && handleConfigChange({ mode: option })"
          >
            <strong>{{ t(`imposter.mode.${option}`) }}</strong>
            <span class="text-sm text-muted-foreground">{{
              t(`imposter.mode.${option}Text`)
            }}</span>
          </button>
        </fieldset>

        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <label class="text-muted text-sm font-medium">
            {{ t('imposter.lobby.infiltrators') }}
            <span class="text-muted-foreground text-xs">
              {{ infiltratorCount === 0 ? t('imposter.lobby.paranoia') : '' }}
            </span>
          </label>
          <div class="flex min-w-0 max-w-full items-center gap-[min(0.75rem,12px)]">
            <button
              class="stepper-btn ui-stepper-btn min-w-[44px] hover-border-imposter"
              :disabled="infiltratorCount <= 0"
              @click="handleConfigChange({ infiltratorCount: infiltratorCount - 1 })"
            >
              -
            </button>
            <span class="text-imposter text-2xl font-extrabold min-w-8 text-center font-mono-num">{{
              infiltratorCount
            }}</span>
            <button
              class="stepper-btn ui-stepper-btn min-w-[44px] hover-border-imposter"
              :disabled="
                infiltratorCount >= Math.min(MAX_INFILTRATOR_COUNT, Math.max(connectedCount - 1, 1))
              "
              @click="handleConfigChange({ infiltratorCount: infiltratorCount + 1 })"
            >
              +
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <label class="text-muted text-sm font-medium">{{ t('imposter.lobby.timer') }}</label>
          <div class="flex min-w-0 max-w-full items-center gap-[min(0.75rem,12px)]">
            <button
              class="stepper-btn ui-stepper-btn min-w-[44px] hover-border-imposter"
              :disabled="discussionDurationMs <= MIN_DISCUSSION_DURATION_MS"
              @click="
                handleConfigChange({
                  discussionDurationMs: discussionDurationMs - DISCUSSION_DURATION_STEP_MS,
                })
              "
            >
              -
            </button>
            <span class="text-imposter text-2xl font-extrabold min-w-14 text-center font-mono-num"
              >{{ discussionDurationMs / 1000 }}s</span
            >
            <button
              class="stepper-btn ui-stepper-btn min-w-[44px] hover-border-imposter"
              :disabled="discussionDurationMs >= MAX_DISCUSSION_DURATION_MS"
              @click="
                handleConfigChange({
                  discussionDurationMs: discussionDurationMs + DISCUSSION_DURATION_STEP_MS,
                })
              "
            >
              +
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
          <label class="text-muted text-sm font-medium">{{
            t('imposter.lobby.targetScore')
          }}</label>
          <div class="flex min-w-0 max-w-full items-center gap-[min(0.75rem,12px)]">
            <button
              class="stepper-btn ui-stepper-btn min-w-[44px] hover-border-imposter"
              :disabled="targetScore <= MIN_TARGET_SCORE"
              @click="handleConfigChange({ targetScore: targetScore - 1 })"
            >
              -
            </button>
            <span class="text-imposter text-2xl font-extrabold min-w-8 text-center font-mono-num">{{
              targetScore
            }}</span>
            <button
              class="stepper-btn ui-stepper-btn min-w-[44px] hover-border-imposter"
              :disabled="targetScore >= MAX_TARGET_SCORE"
              @click="handleConfigChange({ targetScore: targetScore + 1 })"
            >
              +
            </button>
          </div>
        </div>
        <p v-if="errorMessage" class="text-danger text-xs mb-3">{{ errorMessage }}</p>
        <p class="text-muted-foreground text-xs mt-1">
          {{ t('imposter.lobby.targetHint', { score: targetScore }) }}
        </p>

        <div v-if="mode === 'classic'" class="mt-2">
          <label for="imposter-custom-word" class="text-muted text-sm font-medium block mb-2">{{
            t('imposter.lobby.addWord')
          }}</label>
          <div class="flex flex-wrap gap-2">
            <input
              id="imposter-custom-word"
              v-model="newWord"
              type="text"
              :placeholder="t('imposter.lobby.wordPlaceholder')"
              maxlength="40"
              class="ui-input bg-white-5 border-white-10 focus-border-imposter min-w-0 flex-[1_1_8rem] text-sm"
              @keyup.enter="handleSubmitWord"
            />
            <button
              class="ui-btn-primary btn-imposter btn-imposter-hover px-4 py-2.5 text-sm"
              @click="handleSubmitWord"
            >
              {{ t('imposter.lobby.add') }}
            </button>
          </div>
          <p class="text-muted-foreground text-xs mt-1">
            {{ t('imposter.lobby.wordCount', { count: store.room?.wordLibraryCount ?? 0 }) }}
          </p>
        </div>
      </div>

      <button
        id="btn-start-game"
        class="ui-btn-primary ui-btn-lg btn-imposter btn-imposter-hover w-full"
        :disabled="connectedCount < MIN_PLAYERS"
        @click="$emit('startGame')"
      >
        {{ t('imposter.lobby.start') }}
      </button>
      <p v-if="connectedCount < MIN_PLAYERS" class="text-muted-foreground text-sm">
        {{ t('imposter.lobby.needPlayers', { min: MIN_PLAYERS }) }}
      </p>
    </div>

    <!-- Non-host: also allow word submission -->
    <div v-else class="w-full max-w-85 flex flex-col gap-4">
      <p class="text-foreground text-sm" data-testid="imposter-mode">
        <strong>{{ t(`imposter.mode.${mode}`) }}</strong> · {{ t(`imposter.mode.${mode}Text`) }}
      </p>
      <div v-if="mode === 'classic'">
        <label for="imposter-custom-word" class="text-muted text-sm font-medium block mb-2">{{
          t('imposter.lobby.suggestWord')
        }}</label>
        <div class="flex flex-wrap gap-2">
          <input
            id="imposter-custom-word"
            v-model="newWord"
            type="text"
            :placeholder="t('imposter.lobby.wordPlaceholder')"
            maxlength="40"
            class="ui-input bg-white-5 border-white-10 focus-border-imposter min-w-0 flex-[1_1_8rem] text-sm"
            @keyup.enter="handleSubmitWord"
          />
          <button
            class="ui-btn-primary btn-imposter btn-imposter-hover px-4 py-2.5 text-sm"
            @click="handleSubmitWord"
          >
            {{ t('imposter.lobby.add') }}
          </button>
        </div>
        <p class="text-muted-foreground text-xs mt-1">
          {{ t('imposter.lobby.wordCount', { count: store.room?.wordLibraryCount ?? 0 }) }}
        </p>
      </div>
      <div class="text-center text-muted-foreground italic">
        <p>{{ t('imposter.lobby.waitingForHost') }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mode-group {
  display: grid;
  gap: 0.5rem;
  min-width: 0;
}
.mode {
  display: grid;
  gap: 0.125rem;
  padding: 0.75rem min(1rem, 16px);
  border: 1px solid var(--color-border-strong);
  border-radius: 0.5rem;
  background: rgba(255, 255, 255, 0.05);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.mode:focus-visible {
  outline: 2px solid var(--color-imposter);
  outline-offset: 2px;
}
.mode--active {
  border-color: var(--color-imposter);
  background: var(--color-imposter-muted);
}
.btn-imposter {
  background: var(--color-imposter);
  color: white;
}
.btn-imposter-hover:hover:not(:disabled) {
  background: var(--color-imposter-hover);
}
.hover-border-imposter:hover {
  border-color: var(--color-imposter);
}
.hover-text-imposter:hover {
  color: var(--color-imposter);
}
.focus-border-imposter:focus {
  border-color: var(--color-imposter);
}
.bg-white-5 {
  background: rgba(255, 255, 255, 0.05);
}
.border-white-10 {
  border-color: rgba(255, 255, 255, 0.1);
}
.signals-active {
  border-color: var(--color-imposter);
  background: rgba(239, 68, 68, 0.1);
}
</style>
