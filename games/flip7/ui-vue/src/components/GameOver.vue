<script setup lang="ts">
import { computed, ref, onMounted, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { sharedRank } from '@platform/utils/ranking';
import { useGameStore } from '../stores/game';

const emit = defineEmits<{ 'play-again': [] }>();

const { t } = useI18n();
const store = useGameStore();

// Delay action controls so players can absorb the final scoreboard first.
// Matches the GAME_OVER_OVERVIEW_MS delay in App.vue that holds off the
// platform overlay (PlatformAdapter replay/lobby buttons).
const CONTROLS_DELAY_MS = 4000;
const showControls = ref(false);
let controlsTimer: ReturnType<typeof setTimeout> | null = null;

onMounted(() => {
  controlsTimer = setTimeout(() => {
    showControls.value = true;
    controlsTimer = null;
  }, CONTROLS_DELAY_MS);
});

onBeforeUnmount(() => {
  if (controlsTimer) {
    clearTimeout(controlsTimer);
    controlsTimer = null;
  }
});

const winners = computed(
  () =>
    store.room?.winnerIds
      .map((id) => store.room!.players.find((p) => p.id === id))
      .filter(Boolean) ?? []
);

const sortedPlayers = computed(() =>
  [...(store.room?.players ?? [])].sort((a, b) => b.totalScore - a.totalScore)
);

const MEDALS = ['🥇', '🥈', '🥉'];
function rankLabel(score: number): string {
  const rank = sharedRank(
    score,
    sortedPlayers.value.map((player) => player.totalScore)
  );
  return MEDALS[rank - 1] ?? String(rank);
}
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-8 p-[min(1.5rem,24px)]">
    <!-- Winner announcement -->
    <div class="text-center">
      <div class="text-5xl">🏆</div>
      <h1 class="mt-3 text-3xl font-bold text-flip7">
        {{
          winners.length === 1
            ? t('flip7.gameOver.winner', { name: winners[0]?.name })
            : t('flip7.gameOver.title')
        }}
      </h1>
      <p class="mt-2 text-sm text-muted-foreground">
        {{
          winners.length === 1
            ? t('flip7.gameOver.reached', { score: store.room?.targetScore })
            : t('flip7.gameOver.multiple')
        }}
      </p>
    </div>

    <!-- Final scoreboard -->
    <div class="ui-panel w-full max-w-md">
      <p class="ui-section-label mb-3">{{ t('flip7.gameOver.finalScores') }}</p>
      <ol class="space-y-2">
        <li
          v-for="player in sortedPlayers"
          :key="player.id"
          class="flex flex-wrap items-center gap-x-3 rounded-sm px-3 py-2"
          :class="{
            'bg-flip7-muted ring-1 ring-flip7': store.room?.winnerIds.includes(player.id),
            'bg-elevated': !store.room?.winnerIds.includes(player.id),
          }"
        >
          <span class="w-5 text-center text-sm font-bold text-muted-foreground">
            {{ rankLabel(player.totalScore) }}
          </span>
          <span class="min-w-0 flex-[1_1_5rem] wrap-anywhere text-sm font-medium text-foreground">{{
            player.name
          }}</span>
          <span class="text-lg font-bold text-foreground">{{ player.totalScore }}</span>
        </li>
      </ol>
    </div>

    <!-- Play again (host only) — the PlatformAdapter shows its own overlay, but
         we also show a local button for reconnect scenarios or direct usage -->
    <template v-if="showControls">
      <button v-if="store.isHost" class="ui-btn-ghost" type="button" @click="emit('play-again')">
        {{ t('flip7.gameOver.playAgain') }}
      </button>
      <p v-else class="text-sm text-muted-foreground">
        {{ t('flip7.gameOver.waiting') }}
      </p>
    </template>
    <p v-else class="animate-pulse text-sm text-muted-foreground">
      {{ t('flip7.gameOver.reviewing') }}
    </p>
  </div>
</template>
