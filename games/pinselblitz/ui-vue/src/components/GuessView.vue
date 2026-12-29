<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { Board, GuessResult, RoomView } from '@shared/types';
import { MAX_GUESS_LENGTH } from '@shared/constants';
import { useCountdown } from '../composables/useCountdown';
import DrawingBoard from './DrawingBoard.vue';
import GuessList from './GuessList.vue';
import TurnHeader from './TurnHeader.vue';
import WordMask from './WordMask.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  board: Board;
  version: number;
  generation: number;
  deadlineAt: number | null;
  pending: boolean;
  /** Result of the last guess; `n` changes with every guess. */
  feedback: { result: GuessResult; text: string; n: number } | null;
}>();
const emit = defineEmits<{ guess: [text: string]; skip: [] }>();
const { t } = useI18n();
const text = ref('');
const secondsLeft = useCountdown(() => props.deadlineAt);
const drawer = computed(() =>
  props.room.players.find((player) => player.id === props.room.drawerId)
);
const me = computed(() => props.room.players.find((player) => player.id === props.myId));

function submit() {
  const guess = text.value.trim();
  if (!guess || props.pending) return;
  emit('guess', guess);
  text.value = '';
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="pinselblitz-guess"
    aria-labelledby="pinselblitz-guess-title"
  >
    <TurnHeader :room="room" :seconds-left="secondsLeft" :total-seconds="room.drawSeconds" />
    <h2
      id="pinselblitz-guess-title"
      class="mt-2 font-semibold outline-none"
      data-phase-focus
      tabindex="-1"
    >
      {{ t('pinselblitz.guess.title', { name: drawer?.name ?? '' }) }}
    </h2>
    <p v-if="drawer && !drawer.connected" class="text-sm text-warning" role="status">
      {{ t('pinselblitz.guess.drawerOffline', { name: drawer.name }) }}
    </p>
    <div class="workspace mt-3">
      <div class="main">
        <WordMask v-if="!me?.solved" :mask="room.mask" />
        <DrawingBoard
          :board="board"
          :version="version"
          :generation="generation"
          :label="t('pinselblitz.guess.board')"
        />
      </div>
      <div class="main">
        <div v-if="me?.solved" class="solved" role="status" data-testid="pinselblitz-solved">
          <strong>{{ t('pinselblitz.guess.solved', { word: room.me.word ?? '' }) }}</strong>
          <span>{{ t('pinselblitz.guess.gained', { points: me.turnPoints }) }}</span>
        </div>
        <template v-else>
          <form class="form" @submit.prevent="submit">
            <input
              v-model="text"
              class="ui-input"
              type="text"
              :maxlength="MAX_GUESS_LENGTH"
              :aria-label="t('pinselblitz.guess.label')"
              :placeholder="t('pinselblitz.guess.placeholder')"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck="false"
              enterkeyhint="send"
              data-testid="pinselblitz-input"
            />
            <!-- Keeps the focus in the field, so the phone keyboard stays open. -->
            <button
              class="ui-btn-primary"
              type="submit"
              data-testid="pinselblitz-submit"
              @pointerdown.prevent
            >
              {{ t('pinselblitz.guess.submit') }}
            </button>
          </form>
          <p
            class="feedback"
            :class="{ 'feedback--close': feedback?.result === 'close' }"
            role="status"
            data-testid="pinselblitz-feedback"
          >
            <span v-if="feedback" :key="feedback.n">{{
              t(`pinselblitz.guess.${feedback.result === 'close' ? 'close' : 'wrong'}`, {
                text: feedback.text,
              })
            }}</span>
          </p>
        </template>
        <GuessList :room="room" />
        <button
          v-if="isHost"
          class="ui-btn-ghost"
          type="button"
          data-testid="pinselblitz-skip"
          @click="emit('skip')"
        >
          {{ t('pinselblitz.skip') }}
        </button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.workspace,
.main {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  min-width: 0;
}
.workspace {
  gap: 1rem;
}
.main {
  align-content: start;
}
.form {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.form input {
  flex: 100 1 10rem;
  min-width: 0;
}
.form button {
  flex: 1 0 auto;
}
.feedback {
  min-height: 1.5rem;
  overflow-wrap: anywhere;
}
.feedback--close {
  color: var(--color-warning);
  font-weight: 600;
}
.solved {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.25rem 1rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-success);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-success-muted);
}
@media (orientation: landscape) and (max-height: 32rem), (min-width: 64rem) {
  .workspace {
    grid-template-columns: minmax(0, 3fr) minmax(0, 2fr);
    align-items: start;
  }
}
@media (orientation: landscape) and (max-height: 32rem) {
  .workspace {
    --board-width: min(100%, calc((100dvh - 5rem) * 4 / 3));
  }
}
</style>
