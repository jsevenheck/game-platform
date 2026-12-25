<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';
import TeamScore from './TeamScore.vue';

const props = defineProps<{ room: RoomView; myId: string }>();
const { t } = useI18n();
const isCoop = computed(() => props.room.mode === 'coop');
const entries = computed(() =>
  props.room.scores.map(({ playerId, name, points }) => ({ id: playerId, name, points }))
);
const headline = computed(() => {
  const { team, scores } = props.room;
  if (isCoop.value) {
    const share = team.max > 0 ? team.points / team.max : 0;
    if (share >= 0.8) return t('peilung.gameOver.ratingTop');
    if (share >= 0.6) return t('peilung.gameOver.ratingGood');
    if (share >= 0.35) return t('peilung.gameOver.ratingOkay');
    return t('peilung.gameOver.ratingLow');
  }
  const best = Math.max(0, ...scores.map((score) => score.points));
  const winners = best > 0 ? scores.filter((score) => score.points === best) : [];
  if (winners.length === 0) return t('peilung.gameOver.noWinner');
  return t(winners.length === 1 ? 'peilung.gameOver.winner' : 'peilung.gameOver.winners', {
    names: winners.map((winner) => winner.name).join(', '),
  });
});
const formatPoints = (count: number) =>
  t(count === 1 ? 'peilung.points.one' : 'peilung.points.many', { count });
</script>
<template>
  <section class="ui-panel" data-testid="peilung-gameover" aria-labelledby="peilung-gameover-title">
    <h2 id="peilung-gameover-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('peilung.gameOver.title') }}
    </h2>
    <p class="headline mt-2 text-2xl font-semibold">{{ headline }}</p>
    <TeamScore v-if="isCoop" class="mt-5" :team="room.team" />
    <ScoreStandings
      v-else
      :entries="entries"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="peilung-final-standings"
      class="mt-5"
    />
  </section>
</template>

<style scoped>
.headline {
  color: var(--color-peilung);
}
</style>
