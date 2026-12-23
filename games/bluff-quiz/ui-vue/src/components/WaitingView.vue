<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { MIN_BLUFFS_TO_SKIP, MIN_VOTES_TO_SKIP, POINTS_KNEW_ANSWER } from '@shared/constants';

const props = defineProps<{ room: RoomView; isHost: boolean; pending: boolean }>();
const { t } = useI18n();
const emit = defineEmits<{ skip: [] }>();

const done = computed(() => props.room.players.filter((player) => player.isDone));
const missing = computed(() =>
  props.room.players.filter((player) => !player.isDone && player.connected)
);
const relevant = computed(() => done.value.length + missing.value.length);
const canSkip = computed(
  () =>
    props.isHost &&
    done.value.length >= (props.room.phase === 'writing' ? MIN_BLUFFS_TO_SKIP : MIN_VOTES_TO_SKIP)
);
const title = computed(() => {
  if (props.room.me.knewAnswer) return t('bluff-quiz.waiting.knewTitle');
  return props.room.phase === 'writing'
    ? t('bluff-quiz.waiting.bluffSaved')
    : t('bluff-quiz.waiting.voteSaved');
});
const detail = computed(() => {
  const { me, options, phase } = props.room;
  if (me.knewAnswer) return t('bluff-quiz.waiting.knewText', { points: POINTS_KNEW_ANSWER });
  if (phase === 'writing') return t('bluff-quiz.waiting.myBluff', { text: me.bluff ?? '' });
  const picked = options.find((option) => option.id === me.votedOptionId);
  return t('bluff-quiz.waiting.myVote', { text: picked?.text ?? '' });
});
</script>
<template>
  <section
    class="ui-panel text-center"
    data-testid="bluff-quiz-waiting"
    aria-labelledby="bluff-quiz-waiting-title"
  >
    <h2 id="bluff-quiz-waiting-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ title }}
    </h2>
    <p class="mt-2 text-muted-foreground" data-testid="bluff-quiz-waiting-detail">{{ detail }}</p>
    <div class="mt-5" aria-live="polite">
      <p class="text-lg font-semibold">
        {{ t('bluff-quiz.waiting.progress', { done: done.length, total: relevant }) }}
      </p>
      <p v-if="missing.length" class="mt-1 text-muted-foreground">
        {{
          t('bluff-quiz.waiting.waitingFor', {
            names: missing.map((player) => player.name).join(', '),
          })
        }}
      </p>
    </div>
    <div v-if="canSkip" class="mt-5">
      <button
        class="ui-btn-secondary"
        type="button"
        :disabled="pending"
        aria-describedby="bluff-quiz-skip-help"
        data-testid="bluff-quiz-skip"
        @click="emit('skip')"
      >
        {{ t('bluff-quiz.waiting.skip') }}
      </button>
      <p id="bluff-quiz-skip-help" class="mt-2 text-sm text-muted-foreground">
        {{ t('bluff-quiz.waiting.skipHelp') }}
      </p>
    </div>
  </section>
</template>
