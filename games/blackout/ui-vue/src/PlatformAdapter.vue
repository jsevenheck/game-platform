<script setup lang="ts">
/**
 * Platform adapter for Blackout.
 *
 * Receives PlatformGameProps from the platform's GameView, maps them to
 * Blackout's HubIntegrationProps, and detects game-end via the `phase-change`
 * event emitted by the game component.
 */
import { ref, computed } from 'vue';
import { useI18n } from 'vue-i18n';
import GameApp from './App.vue';
import ReplayWish from '@platform/components/ReplayWish.vue';
import { useModalDialog } from '@platform/composables/useModalDialog';

defineProps<{
  matchKey: string;
  playerId: string;
  playerName: string;
  namespace: string;
  joinToken?: string;
  isHost?: boolean;
  onReplayGame?: () => void;
  onReturnToLobby?: () => void;
  actionError?: string;
}>();

const { t } = useI18n();
const gamePhase = ref<string | null>(null);
const gameEnded = computed(() => gamePhase.value === 'ended');

function onPhaseChange(phase: string) {
  gamePhase.value = phase;
}

const dialogRef = ref<HTMLElement | null>(null);
useModalDialog(dialogRef);
</script>

<template>
  <div class="relative min-h-dvh">
    <!-- The actual game, running in embedded/platform mode -->
    <GameApp
      :player-id="playerId"
      :player-name="playerName"
      :session-id="matchKey"
      :ws-namespace="namespace"
      :join-token="joinToken"
      :is-host="isHost"
      @phase-change="onPhaseChange"
    />

    <!-- Platform overlay shown when game ends -->
    <Transition name="fade">
      <div v-if="gameEnded" class="platform-overlay ui-overlay">
        <div
          ref="dialogRef"
          class="ui-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="blackout-postgame-title"
        >
          <h2 id="blackout-postgame-title" class="mb-2 text-2xl font-extrabold">
            {{ t('replay.title') }}
          </h2>
          <ReplayWish />
          <template v-if="isHost">
            <p class="mb-6 text-sm text-muted-foreground">{{ t('replay.prompt') }}</p>
            <div class="flex flex-col gap-3">
              <button class="btn-replay ui-btn-primary" @click="onReplayGame?.()">
                {{ t('replay.playAgain') }}
              </button>
              <button class="btn-lobby ui-btn-secondary" @click="onReturnToLobby?.()">
                {{ t('replay.returnToLobby') }}
              </button>
            </div>
            <p v-if="actionError" class="mt-3 text-center text-sm text-danger" role="alert">
              {{ actionError }}
            </p>
          </template>
          <p v-else class="mt-4 text-sm text-muted-foreground">{{ t('replay.waiting') }}</p>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.btn-replay {
  background: var(--color-blackout-hover);
  color: white;
}
.btn-replay:hover:not(:disabled) {
  background: #6d28d9;
}
</style>
