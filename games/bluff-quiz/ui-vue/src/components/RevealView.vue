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
const truth = computed(() => props.room.result?.options.find((option) => option.isTruth) ?? null);
const bluffs = computed(() => props.room.result?.options.filter((option) => !option.isTruth) ?? []);
const knewIds = computed(() => props.room.result?.knewAnswerIds ?? []);
const standings = computed<StandingEntry[]>(() =>
  props.room.scores.map((score) => ({
    id: score.playerId,
    name: score.name,
    points: score.points,
    delta: props.room.result?.pointsGained[score.playerId] ?? 0,
  }))
);
const names = (ids: string[]) =>
  ids.map((id) => props.room.players.find((player) => player.id === id)?.name ?? '').join(', ');
const formatPoints = (count: number) =>
  t(count === 1 ? 'bluff-quiz.gameOver.point' : 'bluff-quiz.gameOver.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="bluff-quiz-reveal"
    aria-labelledby="bluff-quiz-reveal-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('bluff-quiz.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <h2
      id="bluff-quiz-reveal-title"
      class="mt-2 text-xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ room.question }}
    </h2>

    <div v-if="truth" class="truth mt-5" data-testid="bluff-quiz-truth">
      <h3 class="ui-section-label">{{ t('bluff-quiz.reveal.realAnswer') }}</h3>
      <p class="mt-1 text-2xl font-semibold">{{ truth.text }}</p>
      <p class="mt-2 text-sm">
        {{
          truth.voterIds.length
            ? t('bluff-quiz.reveal.foundBy', { names: names(truth.voterIds) })
            : t('bluff-quiz.reveal.nobodyFound')
        }}
      </p>
      <p v-if="knewIds.length" class="mt-1 text-sm">
        {{ t('bluff-quiz.reveal.knewBy', { names: names(knewIds) }) }}
      </p>
    </div>

    <h3 class="ui-section-label mt-5">{{ t('bluff-quiz.reveal.bluffs') }}</h3>
    <ul v-if="bluffs.length" class="mt-2 grid gap-2" data-testid="bluff-quiz-bluffs">
      <li v-for="bluff in bluffs" :key="bluff.id" class="bluff">
        <strong>{{ bluff.text }}</strong>
        <span class="text-sm text-muted-foreground">{{
          t('bluff-quiz.reveal.bluffBy', { names: names(bluff.authorIds) })
        }}</span>
        <span class="text-sm" :class="{ 'text-muted-foreground': !bluff.voterIds.length }">{{
          bluff.voterIds.length
            ? t('bluff-quiz.reveal.fooled', { names: names(bluff.voterIds) })
            : t('bluff-quiz.reveal.fooledNobody')
        }}</span>
      </li>
    </ul>
    <p v-else class="mt-2 text-muted-foreground">{{ t('bluff-quiz.reveal.noBluffs') }}</p>

    <ScoreStandings
      :entries="standings"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="bluff-quiz-standings"
      class="mt-5"
    />
    <button
      v-if="isHost"
      class="ui-btn-primary mt-5"
      type="button"
      data-testid="bluff-quiz-next-button"
      :disabled="pending"
      @click="emit('next')"
    >
      {{
        pending
          ? t('bluff-quiz.reveal.loading')
          : isLast
            ? t('bluff-quiz.reveal.final')
            : t('bluff-quiz.reveal.next')
      }}
    </button>
    <p v-else class="mt-5 text-muted-foreground" role="status">
      {{ t('bluff-quiz.reveal.waitingForHost') }}
    </p>
  </section>
</template>

<style scoped>
.truth {
  padding: 1rem;
  border: 1px solid var(--color-bluff-quiz);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-bluff-quiz-muted);
}
.bluff {
  display: grid;
  gap: 0.125rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
}
</style>
