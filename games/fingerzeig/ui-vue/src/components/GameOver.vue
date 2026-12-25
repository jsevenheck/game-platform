<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings from '@platform/components/ScoreStandings.vue';
import type { ScoreEntry } from '@shared/types';

const props = defineProps<{ scores: ScoreEntry[]; myId: string }>();
const { t } = useI18n();
const entries = computed(() =>
  props.scores.map(({ playerId, name, points }) => ({ id: playerId, name, points }))
);

/** Everyone who shares the highest positive value. */
function leaders(value: (score: ScoreEntry) => number) {
  const best = Math.max(0, ...props.scores.map(value));
  return { best, scores: best > 0 ? props.scores.filter((score) => value(score) === best) : [] };
}
const winners = computed(() => leaders((score) => score.points).scores);
const mostChosen = computed(() => leaders((score) => score.votesReceived));
const nameList = (scores: ScoreEntry[]) => scores.map((score) => score.name).join(', ');
const formatPoints = (count: number) =>
  t(count === 1 ? 'fingerzeig.gameOver.point' : 'fingerzeig.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="fingerzeig-gameover"
    aria-labelledby="fingerzeig-gameover-title"
  >
    <h2 id="fingerzeig-gameover-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('fingerzeig.gameOver.title') }}
    </h2>
    <p v-if="winners.length" class="winner mt-2 text-2xl font-semibold">
      {{
        t(winners.length === 1 ? 'fingerzeig.gameOver.winner' : 'fingerzeig.gameOver.winners', {
          names: nameList(winners),
        })
      }}
    </p>
    <div v-if="mostChosen.best > 1" class="award mt-4" data-testid="fingerzeig-most-chosen">
      <h3 class="ui-section-label">👉 {{ t('fingerzeig.gameOver.mostChosen') }}</h3>
      <p class="mt-1 font-semibold">
        {{
          t('fingerzeig.gameOver.mostChosenText', {
            names: nameList(mostChosen.scores),
            count: mostChosen.best,
          })
        }}
      </p>
    </div>
    <ScoreStandings
      :entries="entries"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="fingerzeig-final-standings"
      class="mt-5"
    />
  </section>
</template>

<style scoped>
.winner {
  color: var(--color-fingerzeig);
}
.award {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-fingerzeig);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-fingerzeig-muted);
}
</style>
