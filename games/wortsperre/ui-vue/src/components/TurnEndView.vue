<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Outcome, RoomView } from '@shared/types';
import { pointsFor } from '@shared/rules';
import TeamScores from './TeamScores.vue';

const props = defineProps<{ room: RoomView; myId: string; isHost: boolean; pending: boolean }>();
const { t } = useI18n();
const emit = defineEmits<{
  correct: [cardId: string, outcome: Exclude<Outcome, 'open'>];
  next: [];
}>();

const OUTCOMES: Exclude<Outcome, 'open'>[] = ['correct', 'skipped', 'buzzed'];
const ICONS: Record<Outcome, string> = { correct: '✓', skipped: '→', buzzed: '🚫', open: '⏱' };
const isLast = computed(() => props.room.currentTurn >= props.room.totalTurns);
const gained = computed(() =>
  props.room.turnCards.reduce((sum, card) => sum + pointsFor(card.outcome), 0)
);
const signed = (points: number) => (points > 0 ? `+${points}` : String(points).replace('-', '−'));

function correct(cardId: string, event: Event) {
  emit('correct', cardId, (event.target as HTMLSelectElement).value as Exclude<Outcome, 'open'>);
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="wortsperre-turn-end"
    aria-labelledby="wortsperre-turn-end-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('wortsperre.progress', { turn: room.currentTurn, total: room.totalTurns }) }}
    </p>
    <h2
      id="wortsperre-turn-end-title"
      class="mt-2 text-xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{
        t('wortsperre.turnEnd.title', {
          team: t(`wortsperre.team.${room.activeTeam ?? 'a'}`),
          points: signed(gained),
        })
      }}
    </h2>
    <TeamScores class="mt-4" :room="room" :my-id="myId" />
    <button
      v-if="isHost"
      class="ui-btn-primary mt-5"
      type="button"
      :disabled="pending"
      data-testid="wortsperre-next"
      @click="emit('next')"
    >
      {{ isLast ? t('wortsperre.turnEnd.final') : t('wortsperre.turnEnd.next') }}
    </button>
    <p v-else class="mt-5 text-muted-foreground" role="status">
      {{ t('wortsperre.turnEnd.waitingForHost') }}
    </p>

    <h3 class="ui-section-label mt-6">{{ t('wortsperre.turnEnd.cards') }}</h3>
    <p v-if="isHost" class="mt-1 text-sm text-muted-foreground">
      {{ t('wortsperre.turnEnd.correctHelp') }}
    </p>
    <ul class="cards mt-2">
      <li
        v-for="card in room.turnCards"
        :key="card.id"
        class="played"
        data-testid="wortsperre-played"
      >
        <span class="icon" aria-hidden="true">{{ ICONS[card.outcome] }}</span>
        <span class="played-word">{{ card.word }}</span>
        <select
          v-if="isHost"
          class="ui-input result"
          :value="card.outcome"
          :disabled="pending"
          :aria-label="t('wortsperre.turnEnd.resultOf', { word: card.word })"
          data-testid="wortsperre-result"
          @change="correct(card.id, $event)"
        >
          <option v-if="card.outcome === 'open'" value="open" disabled>
            {{ t('wortsperre.outcome.open') }}
          </option>
          <option v-for="outcome in OUTCOMES" :key="outcome" :value="outcome">
            {{ t(`wortsperre.outcome.${outcome}`) }}
          </option>
        </select>
        <span v-else class="result-text" :class="`result--${card.outcome}`">{{
          t(`wortsperre.outcome.${card.outcome}`)
        }}</span>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.cards {
  display: grid;
  gap: 0.375rem;
}
.played {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem 0.625rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 0.5rem);
}
.icon {
  flex: none;
  width: 1.5rem;
  text-align: center;
}
.played-word {
  flex: 1 1 6rem;
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.result {
  width: auto;
  max-width: 100%;
  min-height: 44px;
  padding-block: 0.25rem;
}
.result-text {
  color: var(--color-muted-foreground);
}
.result--correct {
  color: var(--color-success);
}
.result--buzzed {
  color: var(--color-danger);
}
</style>
