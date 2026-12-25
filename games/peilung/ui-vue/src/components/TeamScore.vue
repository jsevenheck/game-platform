<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { TeamScore } from '@shared/types';

const props = defineProps<{ team: TeamScore; gained?: number }>();
const { t } = useI18n();
const percent = computed(() =>
  props.team.max > 0 ? Math.round((props.team.points / props.team.max) * 100) : 0
);
</script>
<template>
  <div class="team" data-testid="peilung-team">
    <div class="team-head">
      <h3 class="ui-section-label">{{ t('peilung.team.title') }}</h3>
      <strong>
        {{ t('peilung.team.total', { points: team.points, max: team.max }) }}
        <span v-if="gained" class="text-success">+{{ gained }}</span>
      </strong>
    </div>
    <div class="track mt-2" aria-hidden="true">
      <div class="fill" :style="{ width: `${percent}%` }" />
    </div>
  </div>
</template>

<style scoped>
.team {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
}
.team-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
}
.track {
  height: 0.625rem;
  border-radius: 999px;
  background: var(--color-elevated);
  overflow: hidden;
}
.fill {
  height: 100%;
  border-radius: inherit;
  background: var(--color-peilung);
}
</style>
