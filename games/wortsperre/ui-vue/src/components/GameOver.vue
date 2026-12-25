<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import TeamScores from './TeamScores.vue';

const props = defineProps<{ room: RoomView; myId: string }>();
const { t } = useI18n();
const headline = computed(() => {
  const { a, b } = props.room.scores;
  if (a === b) return t('wortsperre.gameOver.draw');
  return t('wortsperre.gameOver.winner', { team: t(`wortsperre.team.${a > b ? 'a' : 'b'}`) });
});
</script>
<template>
  <section
    class="ui-panel"
    data-testid="wortsperre-gameover"
    aria-labelledby="wortsperre-gameover-title"
  >
    <h2 id="wortsperre-gameover-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('wortsperre.gameOver.title') }}
    </h2>
    <p class="headline mt-2 text-2xl font-semibold">{{ headline }}</p>
    <TeamScores class="mt-5" :room="room" :my-id="myId" />
  </section>
</template>

<style scoped>
.headline {
  color: var(--color-wortsperre);
}
</style>
