<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import { sharedRank } from '@platform/utils/ranking';
import { useGameStore } from '../stores/game';
import { computed } from 'vue';

const { t } = useI18n();
const store = useGameStore();

const sortedPlayers = computed(() => {
  if (!store.room) return [];
  return [...store.room.players].sort((a, b) => b.score - a.score);
});

const lastResult = computed(() => {
  if (!store.room) return null;
  const history = store.room.roundHistory;
  return history.length > 0 ? history[history.length - 1] : null;
});

const winnerName = computed(() => {
  if (!lastResult.value?.winnerId) return null;
  return store.room?.players.find((p) => p.id === lastResult.value!.winnerId)?.name;
});

const rank = (score: number) =>
  sharedRank(
    score,
    sortedPlayers.value.map((player) => player.score)
  );
</script>

<template>
  <div class="flex flex-col items-center gap-6 px-[min(1rem,16px)] py-8">
    <h2 class="text-foreground">
      {{ t('blackout.scoreboard.complete', { round: lastResult?.roundNumber }) }}
    </h2>

    <div
      v-if="winnerName"
      class="rounded-md bg-blackout-hover max-w-full px-[min(2rem,32px)] py-3 text-center text-xl font-semibold text-white"
    >
      {{ t('blackout.scoreboard.gotItRight', { name: winnerName }) }}
    </div>
    <div
      v-else
      class="rounded-md bg-elevated max-w-full px-[min(2rem,32px)] py-3 text-center text-muted"
    >
      {{ t('blackout.scoreboard.skipped') }}
    </div>

    <div class="w-full max-w-xs">
      <div
        v-for="player in sortedPlayers"
        :key="player.id"
        class="mb-2 flex flex-wrap items-center gap-3 rounded-sm bg-elevated px-3 py-2.5"
        :class="rank(player.score) === 1 && 'border-2 border-blackout'"
      >
        <span class="min-w-8 font-semibold text-muted-foreground">#{{ rank(player.score) }}</span>
        <span class="min-w-0 flex-[1_1_5rem] wrap-anywhere text-foreground">{{ player.name }}</span>
        <span class="text-xl font-bold text-blackout-text">{{ player.score }}</span>
      </div>
    </div>

    <p class="animate-pulse text-muted-foreground">{{ t('blackout.scoreboard.next') }}</p>
  </div>
</template>
