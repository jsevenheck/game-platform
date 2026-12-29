<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';

const props = defineProps<{ room: RoomView }>();
const { t } = useI18n();
/** Newest first, so the latest guess is always in view. */
const guesses = computed(() =>
  [...props.room.guesses].reverse().map((guess) => ({
    ...guess,
    name: props.room.players.find((player) => player.id === guess.playerId)?.name ?? '',
  }))
);
</script>
<template>
  <section aria-labelledby="pinselblitz-guesses-title">
    <h3 id="pinselblitz-guesses-title" class="ui-section-label">
      {{ t('pinselblitz.guess.list') }}
    </h3>
    <ul v-if="guesses.length" class="guesses mt-2" data-testid="pinselblitz-guesses">
      <li v-for="guess in guesses" :key="guess.id" :class="`guess--${guess.result}`">
        <template v-if="guess.result === 'correct'">{{
          t('pinselblitz.guess.solvedBy', { name: guess.name })
        }}</template>
        <template v-else>
          <span class="text-muted-foreground">{{ guess.name }}:</span> {{ guess.text }}
          <em v-if="guess.result === 'close'">{{ t('pinselblitz.guess.closeMark') }}</em>
        </template>
      </li>
    </ul>
    <p v-else class="mt-2 text-sm text-muted-foreground">{{ t('pinselblitz.guess.none') }}</p>
  </section>
</template>

<style scoped>
.guesses {
  display: grid;
  gap: 0.25rem;
  max-height: 14rem;
  overflow-y: auto;
}
.guesses li {
  min-width: 0;
  overflow-wrap: anywhere;
}
.guess--correct {
  color: var(--color-success);
  font-weight: 600;
}
.guess--close em {
  color: var(--color-warning);
  font-style: normal;
}
</style>
