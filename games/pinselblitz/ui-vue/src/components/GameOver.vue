<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';

const props = defineProps<{ room: RoomView; myId: string }>();
const { t } = useI18n();
const winners = computed(() => {
  const best = Math.max(0, ...props.room.players.map((player) => player.points));
  return best > 0 ? props.room.players.filter((player) => player.points === best) : [];
});
const formatPoints = (count: number) =>
  t(count === 1 ? 'pinselblitz.point' : 'pinselblitz.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="pinselblitz-gameover"
    aria-labelledby="pinselblitz-gameover-title"
  >
    <h2
      id="pinselblitz-gameover-title"
      class="text-xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ t('pinselblitz.gameOver.title') }}
    </h2>
    <p v-if="winners.length" class="winner mt-2 text-2xl font-semibold">
      {{
        t(winners.length === 1 ? 'pinselblitz.gameOver.winner' : 'pinselblitz.gameOver.winners', {
          names: winners.map((winner) => winner.name).join(', '),
        })
      }}
    </p>
    <ScoreStandings
      class="mt-5"
      :entries="room.players"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="pinselblitz-final-standings"
    />
  </section>
</template>

<style scoped>
.winner {
  color: var(--color-pinselblitz);
}
</style>
