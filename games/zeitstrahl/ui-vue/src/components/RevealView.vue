<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings, { type StandingEntry } from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';
import { POINTS_EXACT } from '@shared/constants';
import { useYear } from '../composables/useYear';
import TimelineList from './TimelineList.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  pending: boolean;
}>();
const { t } = useI18n();
const { formatYear } = useYear();
const emit = defineEmits<{ next: [] }>();

const isLast = computed(() => props.room.currentRound >= props.room.totalRounds);
const gap = computed(() => props.room.result?.gap ?? 0);
const myPick = computed(() => props.room.result?.picks[props.myId]);
const myGain = computed(() => props.room.result?.pointsGained[props.myId] ?? 0);
const verdict = computed(() => {
  if (myPick.value === undefined) return t('zeitstrahl.reveal.noPick');
  if (myGain.value === POINTS_EXACT) return t('zeitstrahl.reveal.exact', { points: myGain.value });
  if (myGain.value > 0) return t('zeitstrahl.reveal.near', { points: myGain.value });
  return t('zeitstrahl.reveal.wrong');
});

const namesAt = (picked: number) =>
  props.room.players
    .filter((player) => props.room.result?.picks[player.id] === picked)
    .map((player) => player.name)
    .join(', ');
const events = computed(() => [
  ...props.room.timeline.slice(0, gap.value),
  { year: props.room.result?.year ?? 0, text: props.room.eventText ?? '' },
  ...props.room.timeline.slice(gap.value),
]);
/** The new event sits in the list now, so the gaps behind it have moved by one. */
const wrongNamesAt = (index: number) => {
  if (index === gap.value || index === gap.value + 1) return '';
  return namesAt(index > gap.value ? index - 1 : index);
};

const standings = computed<StandingEntry[]>(() =>
  props.room.scores.map((score) => ({
    id: score.playerId,
    name: score.name,
    points: score.points,
    delta: props.room.result?.pointsGained[score.playerId] ?? 0,
  }))
);
const formatPoints = (count: number) =>
  t(count === 1 ? 'zeitstrahl.gameOver.point' : 'zeitstrahl.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="zeitstrahl-reveal"
    aria-labelledby="zeitstrahl-reveal-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('zeitstrahl.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <h2 id="zeitstrahl-reveal-title" class="mt-2" data-phase-focus tabindex="-1">
      <span class="year block font-semibold" data-testid="zeitstrahl-year">{{
        formatYear(room.result?.year ?? 0)
      }}</span>
      {{ room.eventText }}
    </h2>
    <p
      class="mt-2 font-semibold"
      :class="{ 'text-success': myGain === POINTS_EXACT, 'text-warning': myGain === 1 }"
      data-testid="zeitstrahl-verdict"
    >
      {{ verdict }}
    </p>
    <p class="mt-1 text-muted-foreground" data-testid="zeitstrahl-correct">
      {{
        namesAt(gap)
          ? t('zeitstrahl.reveal.correct', { names: namesAt(gap) })
          : t('zeitstrahl.reveal.nobody')
      }}
    </p>

    <button
      v-if="isHost"
      class="ui-btn-primary mt-4"
      type="button"
      data-testid="zeitstrahl-next-button"
      :disabled="pending"
      @click="emit('next')"
    >
      {{
        pending
          ? t('zeitstrahl.reveal.loading')
          : isLast
            ? t('zeitstrahl.reveal.final')
            : t('zeitstrahl.reveal.next')
      }}
    </button>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('zeitstrahl.reveal.waitingForHost') }}
    </p>

    <TimelineList class="mt-5" :events="events" :new-index="gap">
      <template #gap="{ index }">
        <p v-if="wrongNamesAt(index)" class="wrong text-sm" data-testid="zeitstrahl-wrong">
          {{ t('zeitstrahl.reveal.pickedHere', { names: wrongNamesAt(index) }) }}
        </p>
      </template>
    </TimelineList>

    <ScoreStandings
      :entries="standings"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="zeitstrahl-standings"
      class="mt-6"
    />
  </section>
</template>

<style scoped>
.year {
  color: var(--color-zeitstrahl);
  font-size: clamp(2rem, 9vw, 3.25rem);
  line-height: 1.1;
}
.wrong {
  padding: 0.25rem 0.75rem;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  color: var(--color-muted-foreground);
}
</style>
