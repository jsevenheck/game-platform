<script setup lang="ts">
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
const gamePhase = ref('');
const gameEnded = computed(() => gamePhase.value === 'ended');

function onPhaseChange(phase: string) {
  gamePhase.value = phase;
}

const dialogRef = ref<HTMLElement | null>(null);
useModalDialog(dialogRef);
</script>

<template>
  <div class="relative min-h-dvh">
    <GameApp
      :ws-namespace="namespace"
      :session-id="matchKey"
      :player-name="playerName"
      :player-id="playerId"
      :join-token="joinToken"
      :is-host="isHost"
      @phase-change="onPhaseChange"
    />

    <!-- Game-over overlay -->
    <Transition name="fade">
      <div v-if="gameEnded" class="ui-overlay flex items-center justify-center">
        <div
          ref="dialogRef"
          class="ui-dialog flex flex-col gap-3 text-center"
          role="dialog"
          aria-modal="true"
          :aria-label="t('replay.title')"
        >
          <template v-if="isHost">
            <p class="text-lg font-semibold text-foreground">
              {{ t('replay.title') }}
            </p>
            <ReplayWish />
            <button class="ui-btn-primary btn-flip7" type="button" @click="onReplayGame?.()">
              {{ t('replay.playAgain') }}
            </button>
            <button class="ui-btn-secondary" type="button" @click="onReturnToLobby?.()">
              {{ t('replay.returnToLobby') }}
            </button>
            <p v-if="actionError" class="mt-2 text-sm text-danger" role="alert">
              {{ actionError }}
            </p>
          </template>
          <template v-else>
            <p class="text-sm text-muted-foreground">
              {{ t('replay.waiting') }}
            </p>
            <ReplayWish />
          </template>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.btn-flip7 {
  background: linear-gradient(135deg, var(--color-flip7) 0%, #fbbf24 100%);
  box-shadow: 0 2px 10px rgba(245, 158, 11, 0.3);
}

.btn-flip7:hover:not(:disabled) {
  background: linear-gradient(135deg, var(--color-flip7-hover) 0%, var(--color-flip7) 100%);
  box-shadow:
    0 0 22px rgba(245, 158, 11, 0.45),
    0 4px 14px rgba(0, 0, 0, 0.4);
}
</style>
