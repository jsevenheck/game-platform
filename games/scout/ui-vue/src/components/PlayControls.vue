<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { analyzePlay, comparePlayAnalyses } from '@shared/analyzePlay';
import type { ScoutCard } from '@shared/deck';
import type { PlayedSetView } from '@shared/types';
import { useGameStore } from '../stores/game';
import Card from './Card.vue';

const props = defineProps<{
  currentPlay: PlayedSetView | null;
}>();

const emit = defineEmits<{
  playCards: [payload: { startIndex: number; count: number }];
  scout: [];
}>();

const { t } = useI18n();
const store = useGameStore();
const selectedIndexes = ref<number[]>([]);

const sortedSelected = computed(() => [...selectedIndexes.value].sort((a, b) => a - b));
const isContiguous = computed(() => {
  if (sortedSelected.value.length === 0) return false;
  return sortedSelected.value.every(
    (value, index, arr) => index === 0 || value === arr[index - 1] + 1
  );
});
const selectedCards = computed<ScoutCard[]>(() =>
  sortedSelected.value.flatMap((index) => {
    const card = store.myRow[index];
    return card ? [card] : [];
  })
);
const selectedAnalysis = computed(() => {
  if (selectedCards.value.length === 0) return null;
  try {
    return analyzePlay(selectedCards.value);
  } catch {
    return null;
  }
});
const selectedSummary = computed(() => {
  const analysis = selectedAnalysis.value;
  if (!analysis) return null;
  return {
    kind: analysis.kind,
    count: analysis.count,
    lowCard: analysis.lowCard,
    highCard: analysis.highCard,
  };
});
const beatsPlay = computed(() => {
  const candidate = selectedAnalysis.value;
  if (!candidate) return false;
  if (!props.currentPlay) return true;
  try {
    return comparePlayAnalyses(candidate, analyzePlay(props.currentPlay.cards)) > 0;
  } catch {
    return false;
  }
});
const isTwoPlayer = computed(() => store.room?.players.length === 2);
const hasScoutToken = computed(() => !isTwoPlayer.value || (store.self?.scoutTokens ?? 0) > 0);
const canPlay = computed(
  () => store.isMyTurn && isContiguous.value && Boolean(selectedSummary.value) && beatsPlay.value
);

function toggle(index: number) {
  if (!store.isMyTurn) return;
  selectedIndexes.value = selectedIndexes.value.includes(index)
    ? selectedIndexes.value.filter((value) => value !== index)
    : [...selectedIndexes.value, index];
}

function playSelected() {
  if (!canPlay.value) return;
  emit('playCards', { startIndex: sortedSelected.value[0], count: sortedSelected.value.length });
  selectedIndexes.value = [];
}

watch(
  // The row also changes without a change of turn: with two players, scouting keeps the turn.
  () => [store.currentTurnPlayerId, ...store.myRow.map((card) => card.id)].join(),
  () => {
    selectedIndexes.value = [];
  }
);
</script>

<template>
  <section class="ui-panel">
    <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div class="min-w-0 max-w-full wrap-anywhere hyphens-auto">
        <h2 class="text-lg font-bold">{{ t('scout.controls.yourRow') }}</h2>
        <p class="text-sm text-muted">{{ t('scout.controls.selectAdjacent') }}</p>
      </div>
      <div v-if="selectedSummary" class="text-sm text-muted">
        {{
          t('scout.controls.summary', {
            kind: t(`scout.kinds.${selectedSummary.kind}`),
            count: t('scout.cards', { count: selectedSummary.count }, selectedSummary.count),
            low: selectedSummary.lowCard,
            high: selectedSummary.highCard,
          })
        }}
      </div>
    </div>

    <div data-testid="scout-player-row" class="flex gap-2 overflow-x-auto py-4">
      <button
        v-for="(card, index) in store.myRow"
        :key="card.id"
        class="rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-scout"
        type="button"
        :data-testid="`scout-row-card-${index}`"
        :disabled="!store.isMyTurn"
        @click="toggle(index)"
      >
        <Card
          :card="card"
          :selected="selectedIndexes.includes(index)"
          :disabled="!store.isMyTurn"
          compact
        />
      </button>
    </div>

    <div class="mt-4 flex flex-wrap gap-3">
      <button
        class="ui-btn-primary btn-scout"
        type="button"
        :disabled="!canPlay"
        @click="playSelected"
      >
        {{ t('scout.controls.show') }}
      </button>
      <button
        class="ui-btn-secondary"
        type="button"
        :disabled="!store.isMyTurn || !currentPlay || !hasScoutToken"
        @click="emit('scout')"
      >
        {{ t('scout.controls.scout') }}
      </button>
      <p
        v-if="store.isMyTurn && selectedCards.length && !isContiguous"
        class="self-center text-sm text-danger"
      >
        {{ t('scout.controls.notContiguous') }}
      </p>
      <p
        v-else-if="store.isMyTurn && selectedCards.length && !selectedSummary"
        class="self-center text-sm text-danger"
      >
        {{ t('scout.controls.invalidSet') }}
      </p>
      <p
        v-else-if="store.isMyTurn && selectedCards.length && !beatsPlay"
        class="self-center text-sm text-danger"
      >
        {{ t('scout.controls.doesNotBeat') }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.btn-scout {
  background: linear-gradient(135deg, var(--color-scout) 0%, #22d3ee 100%);
}
</style>
