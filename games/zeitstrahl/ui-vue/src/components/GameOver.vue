<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';
import TimelineList from './TimelineList.vue';

const props = defineProps<{ room: RoomView; myId: string }>();
const { t } = useI18n();
const entries = computed(() =>
  props.room.scores.map(({ playerId, name, points, hits }) => ({
    id: playerId,
    name,
    points,
    note: t(hits === 1 ? 'zeitstrahl.gameOver.hit' : 'zeitstrahl.gameOver.hits', { count: hits }),
  }))
);
const winners = computed(() => {
  const best = Math.max(0, ...props.room.scores.map((score) => score.points));
  return best > 0 ? props.room.scores.filter((score) => score.points === best) : [];
});
const formatPoints = (count: number) =>
  t(count === 1 ? 'zeitstrahl.gameOver.point' : 'zeitstrahl.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="zeitstrahl-gameover"
    aria-labelledby="zeitstrahl-gameover-title"
  >
    <h2 id="zeitstrahl-gameover-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('zeitstrahl.gameOver.title') }}
    </h2>
    <p v-if="winners.length" class="winner mt-2 text-2xl font-semibold">
      {{
        t(winners.length === 1 ? 'zeitstrahl.gameOver.winner' : 'zeitstrahl.gameOver.winners', {
          names: winners.map((score) => score.name).join(', '),
        })
      }}
    </p>
    <ScoreStandings
      :entries="entries"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="zeitstrahl-final-standings"
      class="mt-5"
    />
    <details class="timeline mt-4">
      <summary>{{ t('zeitstrahl.gameOver.timeline') }}</summary>
      <TimelineList class="mt-2" :events="room.timeline" />
    </details>
  </section>
</template>

<style scoped>
.winner {
  color: var(--color-zeitstrahl);
}
.timeline summary {
  min-height: 2.75rem;
  padding: 0.625rem 0;
  color: var(--color-zeitstrahl);
  font-weight: 600;
  cursor: pointer;
}
</style>
