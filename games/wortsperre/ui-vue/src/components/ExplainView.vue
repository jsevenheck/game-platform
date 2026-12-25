<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Outcome, RoomView } from '@shared/types';
import { useCountdown } from '../composables/useCountdown';
import TeamScores from './TeamScores.vue';

const URGENT_SECONDS = 10;
/** A double tap, or a buzz meant for the previous card, must not hit a new one. */
const NEW_CARD_LOCK_MS = 400;

const props = defineProps<{
  room: RoomView;
  myId: string;
  deadlineAt: number | null;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ mark: [cardId: string, outcome: Exclude<Outcome, 'open'>] }>();

const secondsLeft = useCountdown(() => props.deadlineAt);
const isUrgent = computed(() => (secondsLeft.value ?? URGENT_SECONDS + 1) <= URGENT_SECONDS);
const isExplainer = computed(() => props.room.explainerId === props.myId);
const explainerName = computed(
  () => props.room.players.find((player) => player.id === props.room.explainerId)?.name ?? ''
);
const card = computed(() => props.room.me.card);
const lastCard = computed(() => props.room.turnCards[props.room.turnCards.length - 1]);
const isLocked = ref(false);
let lockTimer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => card.value?.id,
  () => {
    clearTimeout(lockTimer);
    isLocked.value = true;
    lockTimer = setTimeout(() => (isLocked.value = false), NEW_CARD_LOCK_MS);
  }
);
onBeforeUnmount(() => clearTimeout(lockTimer));

const title = computed(() => {
  if (isExplainer.value) return t('wortsperre.explain.titleExplainer');
  return card.value
    ? t('wortsperre.explain.titleWatcher')
    : t('wortsperre.explain.titleGuesser', { name: explainerName.value });
});

function mark(outcome: Exclude<Outcome, 'open'>) {
  if (card.value && !props.pending && !isLocked.value) emit('mark', card.value.id, outcome);
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="wortsperre-explaining"
    aria-labelledby="wortsperre-explain-title"
  >
    <div class="header">
      <h2 id="wortsperre-explain-title" class="font-semibold" data-phase-focus tabindex="-1">
        {{ title }}
      </h2>
      <p
        class="clock"
        :class="{ 'clock--urgent': isUrgent }"
        role="timer"
        :aria-label="t('wortsperre.explain.timeLeft', { n: secondsLeft ?? 0 })"
        data-testid="wortsperre-clock"
      >
        {{ secondsLeft ?? 0 }}
      </p>
      <!-- Announced once instead of every second. -->
      <span class="sr-only" aria-live="polite">{{
        isUrgent ? t('wortsperre.explain.hurry') : ''
      }}</span>
    </div>

    <template v-if="card">
      <div :key="card.id" class="card mt-4" data-testid="wortsperre-card">
        <p class="word" data-testid="wortsperre-word">{{ card.word }}</p>
        <p class="sr-only">{{ t('wortsperre.explain.forbidden') }}</p>
        <ul class="forbidden" :aria-label="t('wortsperre.explain.forbidden')">
          <li v-for="word in card.forbidden" :key="word">
            <span aria-hidden="true">🚫</span> {{ word }}
          </li>
        </ul>
      </div>
      <div v-if="isExplainer" class="actions mt-4">
        <button
          class="ui-btn-secondary action"
          type="button"
          :disabled="pending || isLocked"
          data-testid="wortsperre-skip-card"
          @click="mark('skipped')"
        >
          {{ t('wortsperre.explain.skip') }}
        </button>
        <button
          class="ui-btn-primary action"
          type="button"
          :disabled="pending || isLocked"
          data-testid="wortsperre-correct"
          @click="mark('correct')"
        >
          {{ t('wortsperre.explain.correct') }}
        </button>
      </div>
      <template v-else>
        <button
          class="ui-btn-danger action buzzer mt-4"
          type="button"
          :disabled="pending || isLocked"
          data-testid="wortsperre-buzz"
          @click="mark('buzzed')"
        >
          {{ t('wortsperre.explain.buzz') }}
        </button>
        <p class="mt-2 text-sm text-muted-foreground">{{ t('wortsperre.explain.buzzHelp') }}</p>
      </template>
    </template>
    <div v-else class="guess mt-4" data-testid="wortsperre-guessing">
      <p class="text-2xl font-semibold">{{ t('wortsperre.explain.guess') }}</p>
      <p class="mt-1 text-muted-foreground">{{ t('wortsperre.explain.guessHelp') }}</p>
    </div>

    <p class="last mt-4" aria-live="polite" data-testid="wortsperre-last">
      <span v-if="lastCard" :key="lastCard.id" :class="`last--${lastCard.outcome}`">
        {{ t(`wortsperre.explain.last.${lastCard.outcome}`, { word: lastCard.word }) }}
      </span>
    </p>
    <TeamScores class="mt-3" :room="room" :my-id="myId" />
  </section>
</template>

<style scoped>
.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}
.header h2 {
  min-width: 0;
}
.clock {
  flex: none;
  min-width: 3.5rem;
  padding: 0.125rem 0.75rem;
  border: 2px solid var(--color-wortsperre);
  border-radius: 999px;
  font-size: 1.5rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.clock--urgent {
  border-color: var(--color-danger);
  color: var(--color-danger);
}
.card {
  overflow: hidden;
  border: 2px solid var(--color-wortsperre);
  border-radius: var(--radius-lg, 0.75rem);
  background: var(--color-card);
  text-align: center;
}
.word {
  padding: 1rem 0.75rem;
  background: var(--color-wortsperre);
  color: #052e1c;
  font-size: clamp(1.5rem, 8vw, 2.25rem);
  font-weight: 800;
  line-height: 1.15;
  overflow-wrap: anywhere;
  hyphens: auto;
}
.forbidden {
  display: grid;
  gap: 0.375rem;
  padding: 0.875rem 0.75rem;
  font-size: 1.125rem;
  font-weight: 600;
}
.actions {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 7.5rem), 1fr));
  gap: 0.75rem;
}
.action {
  min-height: 4rem;
  font-size: 1.125rem;
}
.buzzer {
  width: 100%;
}
.guess {
  padding: 2.5rem 1rem;
  border: 2px dashed var(--color-border-strong);
  border-radius: var(--radius-lg, 0.75rem);
  text-align: center;
}
/* Keeps its height, so the scores do not jump with the first card. */
.last {
  min-height: 1.5rem;
  font-weight: 600;
}
.last--correct {
  color: var(--color-success);
}
.last--buzzed {
  color: var(--color-danger);
}
.last--skipped {
  color: var(--color-muted-foreground);
}
</style>
