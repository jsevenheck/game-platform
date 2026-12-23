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
const winners = computed(() => {
  const best = Math.max(0, ...props.scores.map((score) => score.points));
  return best > 0 ? props.scores.filter((score) => score.points === best) : [];
});
const formatPoints = (count: number) =>
  t(count === 1 ? 'bluff-quiz.gameOver.point' : 'bluff-quiz.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="bluff-quiz-gameover"
    aria-labelledby="bluff-quiz-gameover-title"
  >
    <h2 id="bluff-quiz-gameover-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('bluff-quiz.gameOver.title') }}
    </h2>
    <p v-if="winners.length" class="winner mt-2 text-2xl font-semibold">
      {{
        t(winners.length === 1 ? 'bluff-quiz.gameOver.winner' : 'bluff-quiz.gameOver.winners', {
          names: winners.map((winner) => winner.name).join(', '),
        })
      }}
    </p>
    <ScoreStandings
      :entries="entries"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="bluff-quiz-final-standings"
      class="mt-5"
    />
  </section>
</template>

<style scoped>
.winner {
  color: var(--color-bluff-quiz);
}
</style>
