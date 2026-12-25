<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { MIN_GUESSES_TO_SKIP } from '@shared/constants';
import ScaleTrack, { type Marker } from './ScaleTrack.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  /** Name of the running action, if any. */
  pending: string | null;
}>();
const { t } = useI18n();
const emit = defineEmits<{ submit: [value: number]; skip: [] }>();
const position = ref(50);

const isGiver = computed(() => props.room.clueGiverId === props.myId);
const giverName = computed(
  () => props.room.players.find((player) => player.id === props.room.clueGiverId)?.name ?? ''
);
const canGuess = computed(() => !isGiver.value && props.room.me.guess === null);
const guessers = computed(() =>
  props.room.players.filter((player) => player.id !== props.room.clueGiverId)
);
const done = computed(() => guessers.value.filter((player) => player.isDone));
const missing = computed(() =>
  guessers.value.filter((player) => !player.isDone && player.connected)
);
const canSkip = computed(
  () =>
    props.isHost &&
    !canGuess.value &&
    missing.value.length > 0 &&
    done.value.length >= MIN_GUESSES_TO_SKIP
);
const ownMarker = computed<Marker[]>(() => {
  const { guess } = props.room.me;
  const name = props.room.players.find((player) => player.id === props.myId)?.name ?? '';
  return guess === null ? [] : [{ id: props.myId, name, value: guess, isMine: true }];
});
</script>
<template>
  <section class="ui-panel" data-testid="peilung-guessing" aria-labelledby="peilung-guess-title">
    <p class="text-sm text-muted-foreground">
      {{ t('peilung.progress', { round: room.currentRound, total: room.totalRounds }) }}
      ·
      {{ isGiver ? t('peilung.guess.yourHint') : t('peilung.guess.hintBy', { name: giverName }) }}
    </p>
    <h2 id="peilung-guess-title" class="clue mt-2" data-phase-focus tabindex="-1">
      {{ room.clue }}
    </h2>

    <template v-if="room.scale">
      <form v-if="canGuess" class="mt-5" @submit.prevent="emit('submit', position)">
        <ScaleTrack v-model="position" :left="room.scale.left" :right="room.scale.right" />
        <p class="mt-4 text-muted-foreground">{{ t('peilung.guess.instruction') }}</p>
        <button
          class="ui-btn-primary mt-4"
          type="submit"
          :disabled="pending !== null"
          data-testid="peilung-guess-submit"
        >
          {{ t('peilung.guess.submit') }}
        </button>
      </form>
      <ScaleTrack
        v-else
        class="mt-5"
        :left="room.scale.left"
        :right="room.scale.right"
        :target="room.me.target"
        :markers="ownMarker"
      />
    </template>

    <div v-if="!canGuess" class="mt-5 text-center" aria-live="polite">
      <p class="font-semibold" data-testid="peilung-waiting">
        {{
          t('peilung.guess.progress', { done: done.length, total: done.length + missing.length })
        }}
      </p>
      <p v-if="missing.length" class="mt-1 text-sm text-muted-foreground">
        {{
          t('peilung.guess.waitingFor', {
            names: missing.map((player) => player.name).join(', '),
          })
        }}
      </p>
      <p v-if="isGiver" class="mt-1 text-sm text-muted-foreground">
        {{ t('peilung.guess.pokerFace') }}
      </p>
    </div>
    <div v-if="canSkip" class="mt-4 text-center">
      <button
        class="ui-btn-secondary"
        type="button"
        :disabled="pending !== null"
        data-testid="peilung-skip"
        @click="emit('skip')"
      >
        {{ t('peilung.guess.skip') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.clue {
  color: var(--color-peilung);
  font-size: clamp(1.75rem, 8vw, 2.75rem);
  font-weight: 700;
  line-height: 1.15;
}
</style>
