<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings, { type StandingEntry } from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ next: [] }>();

const isLast = computed(() => props.room.currentRound >= props.room.totalRounds);
const majorityIds = computed(() => props.room.result?.majorityIds ?? []);
const myGain = computed(() => props.room.result?.pointsGained[props.myId] ?? 0);
const names = (ids: string[]) =>
  ids.map((id) => props.room.players.find((player) => player.id === id)?.name ?? '').join(', ');
const bars = computed(() => {
  const tally = props.room.result?.tally ?? [];
  const most = tally[0]?.voterIds.length ?? 1;
  return tally.map(({ playerId, voterIds }) => ({
    playerId,
    name: names([playerId]),
    voters: names(voterIds),
    votes: voterIds.length,
    width: `${(voterIds.length / most) * 100}%`,
    isTop: majorityIds.value.includes(playerId),
  }));
});
const standings = computed<StandingEntry[]>(() =>
  props.room.scores.map((score) => ({
    id: score.playerId,
    name: score.name,
    points: score.points,
    delta: props.room.result?.pointsGained[score.playerId] ?? 0,
  }))
);
const formatPoints = (count: number) =>
  t(count === 1 ? 'fingerzeig.gameOver.point' : 'fingerzeig.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="fingerzeig-reveal"
    aria-labelledby="fingerzeig-reveal-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('fingerzeig.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <p class="mt-2">{{ room.prompt }}</p>
    <h2
      id="fingerzeig-reveal-title"
      class="verdict mt-2 font-semibold"
      :class="{ 'verdict--clear': majorityIds.length }"
      data-phase-focus
      tabindex="-1"
      data-testid="fingerzeig-verdict"
    >
      {{
        majorityIds.length
          ? t('fingerzeig.reveal.majority', { names: names(majorityIds) })
          : t('fingerzeig.reveal.noMajority')
      }}
    </h2>
    <p v-if="myGain" class="mt-1 text-success">
      {{ t('fingerzeig.reveal.gained', { points: myGain }) }}
    </p>

    <ul class="mt-5 grid gap-3" data-testid="fingerzeig-tally">
      <li v-for="bar in bars" :key="bar.playerId">
        <div class="bar-head">
          <strong>{{ bar.name }}</strong>
          <span class="tabular-nums">{{
            t(bar.votes === 1 ? 'fingerzeig.reveal.vote' : 'fingerzeig.reveal.votes', {
              count: bar.votes,
            })
          }}</span>
        </div>
        <div class="track" aria-hidden="true">
          <div class="fill" :class="{ 'fill--top': bar.isTop }" :style="{ width: bar.width }" />
        </div>
        <p class="mt-1 text-sm text-muted-foreground">
          {{ t('fingerzeig.reveal.pointedBy', { names: bar.voters }) }}
        </p>
      </li>
    </ul>

    <button
      v-if="isHost"
      class="ui-btn-primary mt-5"
      type="button"
      data-testid="fingerzeig-next-button"
      :disabled="pending"
      @click="emit('next')"
    >
      {{
        pending
          ? t('fingerzeig.reveal.loading')
          : isLast
            ? t('fingerzeig.reveal.final')
            : t('fingerzeig.reveal.next')
      }}
    </button>
    <p v-else class="mt-5 text-muted-foreground" role="status">
      {{ t('fingerzeig.reveal.waitingForHost') }}
    </p>

    <ScoreStandings
      :entries="standings"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="fingerzeig-standings"
      class="mt-6"
    />
  </section>
</template>

<style scoped>
.verdict {
  font-size: clamp(1.375rem, 5vw, 2rem);
  line-height: 1.25;
}
.verdict--clear {
  color: var(--color-fingerzeig);
}
.bar-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 0.75rem;
}
.track {
  height: 0.625rem;
  margin-top: 0.25rem;
  border-radius: 999px;
  background: var(--color-elevated);
  overflow: hidden;
}
.fill {
  height: 100%;
  border-radius: inherit;
  background: var(--color-border-strong);
  animation: grow 0.6s ease-out;
}
.fill--top {
  background: var(--color-fingerzeig);
}
@keyframes grow {
  from {
    width: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .fill {
    animation: none;
  }
}
</style>
