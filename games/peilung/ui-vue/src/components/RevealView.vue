<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings, { type StandingEntry } from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';
import { MAX_TURN_POINTS } from '@shared/constants';
import ScaleTrack, { type Marker } from './ScaleTrack.vue';
import TeamScore from './TeamScore.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ next: [] }>();

const isLast = computed(() => props.room.currentRound >= props.room.totalRounds);
const isCoop = computed(() => props.room.mode === 'coop');
const nameOf = (id: string | null) =>
  props.room.players.find((player) => player.id === id)?.name ?? '';
const guesses = computed(() =>
  (props.room.result?.guesses ?? []).map((guess) => ({
    ...guess,
    name: nameOf(guess.playerId),
    isMine: guess.playerId === props.myId,
  }))
);
const markers = computed<Marker[]>(() =>
  guesses.value.map(({ playerId, name, value, isMine }) => ({ id: playerId, name, value, isMine }))
);
const headline = computed(() => {
  const { result } = props.room;
  if (!result || result.guesses.length === 0) return t('peilung.reveal.noGuesses');
  if (result.averagePoints >= MAX_TURN_POINTS) return t('peilung.reveal.perfect');
  if (result.averagePoints >= 3) return t('peilung.reveal.close');
  if (result.averagePoints >= 1) return t('peilung.reveal.okay');
  return t('peilung.reveal.miss');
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
  t(count === 1 ? 'peilung.points.one' : 'peilung.points.many', { count });
</script>
<template>
  <section class="ui-panel" data-testid="peilung-reveal" aria-labelledby="peilung-reveal-title">
    <p class="text-sm text-muted-foreground">
      {{ t('peilung.progress', { round: room.currentRound, total: room.totalRounds }) }} ·
      {{ t('peilung.guess.hintBy', { name: nameOf(room.clueGiverId) }) }}
    </p>
    <p class="clue mt-2" data-testid="peilung-reveal-clue">{{ room.clue }}</p>
    <h2 id="peilung-reveal-title" class="mt-1 text-lg" data-phase-focus tabindex="-1">
      {{ headline }}
    </h2>
    <ScaleTrack
      v-if="room.scale && room.result"
      class="mt-5"
      :left="room.scale.left"
      :right="room.scale.right"
      :target="room.result.target"
      :markers="markers"
    />

    <ul v-if="guesses.length" class="guesses mt-5" data-testid="peilung-guesses">
      <li v-for="guess in guesses" :key="guess.playerId" :class="{ mine: guess.isMine }">
        <span>{{ guess.name }}</span>
        <strong>+{{ guess.points }}</strong>
      </li>
    </ul>

    <TeamScore
      v-if="isCoop && room.result"
      class="mt-5"
      :team="room.team"
      :gained="room.result.averagePoints"
    />
    <p v-else-if="guesses.length" class="mt-3 text-sm text-muted-foreground">
      {{
        t('peilung.reveal.giverPoints', {
          name: nameOf(room.clueGiverId),
          points: formatPoints(room.result?.averagePoints ?? 0),
        })
      }}
    </p>

    <button
      v-if="isHost"
      class="ui-btn-primary mt-5"
      type="button"
      data-testid="peilung-next-button"
      :disabled="pending"
      @click="emit('next')"
    >
      {{ isLast ? t('peilung.reveal.final') : t('peilung.reveal.next') }}
    </button>
    <p v-else class="mt-5 text-muted-foreground" role="status">
      {{ t('peilung.reveal.waitingForHost') }}
    </p>

    <ScoreStandings
      v-if="!isCoop"
      :entries="standings"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="peilung-standings"
      class="mt-6"
    />
  </section>
</template>

<style scoped>
.clue {
  color: var(--color-peilung);
  font-size: clamp(1.5rem, 7vw, 2.25rem);
  font-weight: 700;
  line-height: 1.15;
}
.guesses {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 9rem), 1fr));
  gap: 0.375rem;
}
.guesses li {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 0.5rem);
}
.guesses .mine {
  border-color: var(--color-peilung);
}
.guesses span {
  min-width: 0;
}
.guesses strong {
  flex: none;
  font-variant-numeric: tabular-nums;
}
</style>
