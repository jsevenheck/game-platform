<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { sharedRank } from '@platform/utils/ranking';
import type { ScoreEntry } from '@shared/types';
const props = defineProps<{ scores: ScoreEntry[]; winnerIds: string[] }>();
const { t } = useI18n();
// The Pink Cow holder cannot win, however many cows they have, so winners always come first.
const standing = (score: ScoreEntry) =>
  score.cows + (props.winnerIds.includes(score.playerId) ? Number.MAX_SAFE_INTEGER / 2 : 0);
const rank = (score: ScoreEntry) => sharedRank(standing(score), props.scores.map(standing));
const sorted = computed(() =>
  [...props.scores].sort((a, b) => standing(b) - standing(a) || a.name.localeCompare(b.name))
);
</script>
<template>
  <section
    class="ui-panel"
    data-testid="herd-mentality-gameover"
    aria-labelledby="herd-mentality-gameover-title"
  >
    <h2
      id="herd-mentality-gameover-title"
      class="text-xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ t('herd-mentality.gameOver.title') }}
    </h2>
    <ol class="ui-player-list mt-4" :aria-label="t('herd-mentality.gameOver.ranking')">
      <li v-for="score in sorted" :key="score.playerId" class="ui-player-item">
        <span class="rank" aria-hidden="true">{{ rank(score) }}.</span
        ><span class="ui-avatar" aria-hidden="true">{{ score.name.charAt(0).toUpperCase() }}</span
        ><span>{{ score.name }}</span
        ><span class="score ml-auto font-semibold"
          >{{
            t(score.cows === 1 ? 'herd-mentality.gameOver.cow' : 'herd-mentality.gameOver.cows', {
              count: score.cows,
            })
          }}<span v-if="score.hasPinkCow"> · {{ t('herd-mentality.gameOver.pinkCow') }}</span></span
        >
      </li>
    </ol>
  </section>
</template>

<style scoped>
/* Only the name may break inside a word. */
.rank,
.score {
  overflow-wrap: normal;
}
.rank {
  flex: none;
}
</style>
