<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';
import SkipWaiting from '@platform/components/SkipWaiting.vue';
import { MIN_VOTES_TO_SKIP } from '@shared/constants';
import type { PlayerView } from '@shared/types';
import { useGameStore } from '../stores/game';

const { t } = useI18n();
const store = useGameStore();

const emit = defineEmits<{
  submitVote: [targetId: string];
  skip: [];
}>();

const selectedTarget = ref<string | null>(null);
const now = ref(Date.now());
let timerInterval: ReturnType<typeof setInterval> | null = null;

onMounted(() => {
  timerInterval = setInterval(() => {
    now.value = Date.now();
  }, 1000);
});

onUnmounted(() => {
  if (timerInterval) clearInterval(timerInterval);
});

const isDiscussion = computed(() => store.phase === 'discussion');
const isVoting = computed(() => store.phase === 'voting');

const timeRemaining = computed(() => {
  if (!store.room?.discussionEndsAt) return 0;
  return Math.max(0, Math.ceil((store.room.discussionEndsAt - now.value) / 1000));
});

const timerPercent = computed(() => {
  return (
    (timeRemaining.value /
      (store.room?.discussionDurationMs ? store.room.discussionDurationMs / 1000 : 1)) *
    100
  );
});

const orderedPlayers = computed(() => {
  if (!store.room) {
    return [];
  }

  const playersById = new Map(store.room.players.map((player) => [player.id, player]));
  return store.room.descriptionOrder
    .map((playerId) => playersById.get(playerId))
    .filter((player): player is PlayerView => Boolean(player));
});

// Offline players stay votable, otherwise the imposter could dodge the vote by dropping out.
const otherPlayers = computed(() =>
  orderedPlayers.value.filter((player) => player.id !== store.playerId)
);

const votedIds = computed(() => store.room?.submittedVoteIds ?? []);
const expectedVoters = computed(
  () =>
    store.room?.players.filter(
      (player: PlayerView) => player.connected || votedIds.value.includes(player.id)
    ).length ?? 0
);

const missingNames = computed(
  () =>
    store.room?.players
      .filter((player: PlayerView) => player.connected && !votedIds.value.includes(player.id))
      .map((player: PlayerView) => player.name) ?? []
);

function handleVote() {
  if (!selectedTarget.value || store.hasVoted) return;
  emit('submitVote', selectedTarget.value);
}

function getDescriptionText(playerId: string): string {
  const description = store.room?.descriptions?.[playerId];
  if (description === '') {
    return t('imposter.description.skippedByHost');
  }
  return description ?? '...';
}
</script>

<template>
  <div
    class="flex flex-col items-center gap-6 px-[min(1rem,16px)] py-8 min-h-dvh bg-linear-to-br from-imposter-gradient-1 via-imposter-gradient-2 to-imposter-gradient-3"
    :class="{ 'voting-phase': isVoting }"
  >
    <div
      class="round-badge bg-imposter-muted text-imposter px-4 py-1.5 rounded-full text-sm font-bold tracking-wide uppercase border border-imposter/30"
    >
      {{ t('imposter.common.round', { round: store.room?.roundNumber }) }}
    </div>

    <div class="w-full max-w-100">
      <h2 class="text-foreground text-lg mb-4 text-center">
        {{ t('imposter.voting.descriptions') }}
      </h2>
      <div class="flex flex-col gap-2">
        <div
          v-for="player in orderedPlayers"
          :key="player.id"
          class="px-4 py-3 bg-white/4 border border-white/8 rounded-lg transition-all"
          :class="{ 'border-imposter/30! bg-imposter/5!': player.id === store.playerId }"
        >
          <div class="flex flex-wrap items-center gap-2 mb-1">
            <span class="text-muted text-xs font-semibold">{{ player.name }}</span>
            <span
              v-if="player.id === store.playerId"
              class="ui-badge bg-imposter-muted text-imposter"
              >{{ t('imposter.common.you') }}</span
            >
          </div>
          <p class="text-foreground text-base font-medium">
            {{ getDescriptionText(player.id) }}
          </p>
        </div>
      </div>
    </div>

    <div v-if="isDiscussion" class="w-full max-w-100">
      <h2 class="text-foreground text-lg mb-4 text-center">
        {{ t('imposter.voting.discussion') }}
      </h2>
      <div class="flex flex-col items-center gap-4">
        <div class="relative w-30 h-30">
          <svg viewBox="0 0 100 100" class="w-full h-full -rotate-90">
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke="rgba(255,255,255,0.08)"
              stroke-width="6"
            />
            <circle
              cx="50"
              cy="50"
              r="42"
              fill="none"
              stroke-width="6"
              stroke-linecap="round"
              class="transition-[stroke-dasharray] duration-1000 linear"
              :style="{
                strokeDasharray: `${timerPercent * 2.64} 264`,
                stroke: timeRemaining < 10 ? '#ef4444' : 'var(--color-imposter)',
              }"
            />
          </svg>
          <span
            class="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-4xl font-black font-mono-num"
            :class="timeRemaining < 10 ? 'text-danger animate-pulse' : 'text-imposter'"
          >
            {{ timeRemaining }}
          </span>
        </div>
        <p class="text-muted-foreground text-sm italic">{{ t('imposter.voting.discuss') }}</p>
      </div>
    </div>

    <div v-if="isVoting" class="w-full max-w-100">
      <h2 class="text-foreground text-lg mb-4 text-center">{{ t('imposter.voting.castVote') }}</h2>

      <div v-if="!store.hasVoted" class="flex flex-col gap-2">
        <button
          v-for="player in otherPlayers"
          :key="player.id"
          class="vote-btn flex items-center justify-between px-4 py-3.5 bg-white/4 border-2 border-white/10 rounded-lg cursor-pointer text-foreground text-base transition-all hover:border-imposter/40 hover:bg-imposter/5"
          :class="{ 'signals-active': selectedTarget === player.id }"
          @click="selectedTarget = player.id"
        >
          <span class="min-w-0 text-left font-medium wrap-anywhere">{{ player.name }}</span>
          <span v-if="selectedTarget === player.id" class="text-imposter font-bold text-lg"
            >&#10003;</span
          >
        </button>
        <button
          id="btn-confirm-vote"
          class="ui-btn-primary btn-imposter btn-imposter-hover w-full py-4 mt-3"
          :disabled="!selectedTarget"
          @click="handleVote"
        >
          {{ t('imposter.voting.confirm') }}
        </button>
      </div>

      <div v-else class="text-center p-4 bg-success-muted border border-success/20 rounded-lg">
        <p class="text-success font-semibold">{{ t('imposter.voting.voted') }}</p>
      </div>

      <div class="mt-4 text-center">
        <p class="text-muted-foreground text-xs mb-2">
          {{
            t('imposter.voting.votedCount', {
              count: votedIds.length,
              total: expectedVoters,
            })
          }}
        </p>
        <div class="ui-progress-track">
          <div
            class="ui-progress-fill btn-imposter"
            :style="{
              transform: `scaleX(${votedIds.length / (expectedVoters || 1)})`,
            }"
          ></div>
        </div>
        <SkipWaiting
          v-if="store.hasVoted"
          class="mt-3 text-sm"
          :names="missingNames"
          :can-skip="store.isHost && votedIds.length >= MIN_VOTES_TO_SKIP"
          :help="t('imposter.voting.skipHelp')"
          test-id="imposter-skip"
          @skip="$emit('skip')"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.btn-imposter {
  background: var(--color-imposter);
  color: white;
}
.btn-imposter-hover:hover:not(:disabled) {
  background: var(--color-imposter-hover);
}
.hover-border-imposter:hover {
  border-color: var(--color-imposter);
}
.hover-text-imposter:hover {
  color: var(--color-imposter);
}
.focus-border-imposter:focus {
  border-color: var(--color-imposter);
}
.bg-white-5 {
  background: rgba(255, 255, 255, 0.05);
}
.border-white-10 {
  border-color: rgba(255, 255, 255, 0.1);
}
.signals-active {
  border-color: var(--color-imposter);
  background: rgba(239, 68, 68, 0.1);
}
</style>
