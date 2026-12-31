<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import SkipWaiting from '@platform/components/SkipWaiting.vue';
import type { RoomView } from '@shared/types';
import { MIN_VOTES_TO_SKIP } from '@shared/constants';

const props = defineProps<{ room: RoomView; myId: string; isHost: boolean; pending: boolean }>();
const { t } = useI18n();
const emit = defineEmits<{ vote: [targetPlayerId: string]; skip: [] }>();
const selectedId = ref('');
const canVote = computed(() =>
  props.room.players.some(
    (player) => player.id === props.myId && player.connected && player.participating
  )
);

// Someone who voted and then dropped still counts towards the progress.
const expectedVoters = computed(() =>
  props.room.players.filter(
    (player) => player.participating && (player.connected || player.hasVoted)
  )
);

const missingNames = computed(() =>
  expectedVoters.value.filter((player) => !player.hasVoted).map((player) => player.name)
);
const votedCount = computed(() => expectedVoters.value.filter((player) => player.hasVoted).length);
const hasVoted = computed(
  () => props.room.votes.find((vote) => vote.playerId === props.myId)?.hasVoted === true
);
const canSkip = computed(
  () => props.isHost && (hasVoted.value || !canVote.value) && votedCount.value >= MIN_VOTES_TO_SKIP
);

function submit() {
  if (!canVote.value || !selectedId.value || props.pending) return;
  emit('vote', selectedId.value);
}
</script>

<template>
  <section class="ui-panel" data-testid="kritzelagent-voting" aria-labelledby="voting-title">
    <p class="text-sm text-muted-foreground">{{ t('kritzelagent.voting.done') }}</p>
    <h2 id="voting-title" data-phase-focus tabindex="-1">
      {{ t('kritzelagent.voting.title') }}
    </h2>
    <p class="mt-2 text-sm text-muted-foreground">
      {{ t('kritzelagent.voting.hint') }}
    </p>
    <form class="kritzelagent-voting" @submit.prevent="submit">
      <fieldset :disabled="!canVote || pending || hasVoted">
        <legend class="sr-only">{{ t('kritzelagent.voting.legend') }}</legend>
        <div class="kritzelagent-voting__grid">
          <label
            v-for="player in room.players.filter(
              (candidate) => candidate.participating && candidate.id !== myId
            )"
            :key="player.id"
            class="kritzelagent-vote-option"
            :class="{ 'kritzelagent-vote-option--selected': selectedId === player.id }"
          >
            <input
              v-model="selectedId"
              type="radio"
              name="kritzelagent-suspect"
              :value="player.id"
            />
            <span>{{ player.name }}</span>
          </label>
        </div>
      </fieldset>
      <button
        class="ui-btn-primary"
        type="submit"
        :disabled="!canVote || pending || !selectedId || hasVoted"
      >
        {{ pending ? t('kritzelagent.voting.sending') : t('kritzelagent.voting.submit') }}
      </button>
    </form>
    <p class="mt-3 text-sm text-muted-foreground" aria-live="polite">
      {{
        t('kritzelagent.voting.progress', {
          voted: votedCount,
          total: expectedVoters.length,
        })
      }}
    </p>
    <SkipWaiting
      class="mt-4"
      :names="missingNames"
      :can-skip="canSkip"
      :help="t('kritzelagent.voting.skipHelp')"
      :pending="pending"
      test-id="kritzelagent-skip"
      @skip="emit('skip')"
    />
  </section>
</template>

<style scoped>
.kritzelagent-voting {
  display: grid;
  gap: 1rem;
  margin-top: 1rem;
}
.kritzelagent-voting__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(10rem, 100%), 1fr));
  gap: 0.75rem;
}
.kritzelagent-vote-option {
  display: flex;
  min-height: 3rem;
  align-items: center;
  gap: 0.65rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  padding: 0.75rem;
  cursor: pointer;
}
.kritzelagent-vote-option:focus-within,
.kritzelagent-vote-option--selected {
  border-color: var(--color-kritzelagent);
  background: var(--color-kritzelagent-muted);
}
.kritzelagent-vote-option input {
  accent-color: var(--color-kritzelagent);
}
</style>
