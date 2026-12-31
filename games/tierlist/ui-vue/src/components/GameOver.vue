<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings from '@platform/components/ScoreStandings.vue';
import type { ClosestPair, ScoreEntry } from '@shared/types';

const props = defineProps<{
  scores: ScoreEntry[];
  closestPair: ClosestPair | null;
  myId: string;
}>();
const { t } = useI18n();
const entries = computed(() =>
  props.scores.map(({ playerId, name, points }) => ({ id: playerId, name, points }))
);
const winners = computed(() => {
  const best = Math.max(0, ...props.scores.map((score) => score.points));
  return best > 0 ? props.scores.filter((score) => score.points === best) : [];
});
const nameOf = (id: string) => props.scores.find((score) => score.playerId === id)?.name ?? '';
const formatPoints = (count: number) =>
  t(count === 1 ? 'tierlist.gameOver.point' : 'tierlist.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="tierlist-gameover"
    aria-labelledby="tierlist-gameover-title"
  >
    <h2 id="tierlist-gameover-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('tierlist.gameOver.title') }}
    </h2>
    <p v-if="winners.length" class="winner mt-2 text-2xl font-semibold">
      {{
        t(winners.length === 1 ? 'tierlist.gameOver.winner' : 'tierlist.gameOver.winners', {
          names: winners.map((score) => score.name).join(', '),
        })
      }}
    </p>
    <div v-if="closestPair" class="award mt-4" data-testid="tierlist-closest-pair">
      <h3 class="ui-section-label">🤝 {{ t('tierlist.gameOver.closest') }}</h3>
      <p class="mt-1 font-semibold">
        {{
          t('tierlist.gameOver.closestText', {
            a: nameOf(closestPair.playerIds[0]),
            b: nameOf(closestPair.playerIds[1]),
            percent: closestPair.percent,
          })
        }}
      </p>
    </div>
    <ScoreStandings
      :entries="entries"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="tierlist-final-standings"
      class="mt-5"
    />
  </section>
</template>

<style scoped>
.winner {
  color: var(--color-tierlist);
}
.award {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-tierlist);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-tierlist-muted);
}
</style>
