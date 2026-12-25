<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { TEAMS } from '@shared/rules';

const props = defineProps<{ room: RoomView; myId: string }>();
const { t } = useI18n();
const myTeam = computed(() => props.room.players.find((player) => player.id === props.myId)?.team);
</script>
<template>
  <ul class="scores" data-testid="wortsperre-scores" :aria-label="t('wortsperre.score.title')">
    <li
      v-for="team in TEAMS"
      :key="team"
      class="score"
      :class="[`score--${team}`, { 'score--active': team === room.activeTeam }]"
      :data-testid="`wortsperre-score-${team}`"
    >
      <span class="name">
        {{ t(`wortsperre.team.${team}`) }}
        <span v-if="team === myTeam" class="ui-badge">{{ t('wortsperre.team.yours') }}</span>
      </span>
      <strong class="points">{{ room.scores[team] }}</strong>
    </li>
  </ul>
</template>

<style scoped>
.scores {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr));
  gap: 0.625rem;
}
.score {
  --team: #60a5fa;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0.875rem;
  border: 1px solid var(--color-border-strong);
  border-left: 4px solid var(--team);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
}
.score--b {
  --team: #fbbf24;
}
.score--active {
  border-color: var(--team);
}
.name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.5rem;
  min-width: 0;
}
.points {
  color: var(--team);
  font-size: 1.5rem;
  font-variant-numeric: tabular-nums;
}
</style>
