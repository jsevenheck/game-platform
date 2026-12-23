<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { useGameStore } from '../stores/game';

const { t } = useI18n();
const store = useGameStore();

defineEmits<{
  reveal: [];
  reroll: [];
  selectWinner: [winnerId: string];
  skip: [];
}>();

const round = computed(() => store.currentRound);
const isReader = computed(() => store.isReader);
const canSkip = computed(() => store.isHost || store.isOwner);

const taskText = computed(() => {
  if (!round.value?.task) return '';
  const letter = round.value.letter ?? '';
  return round.value.task.text.replace('{letter}', letter);
});

const isCategoryReused = computed(() => {
  const id = round.value?.category?.id;
  if (!id) return false;
  return store.room?.usedCategoryIds.includes(id) ?? false;
});

const selectablePlayers = computed(() => {
  const currentRound = round.value;
  const players = store.room?.players ?? [];
  if (!currentRound) return [];
  return players.filter((player) => player.id !== currentRound.readerId && player.connected);
});
</script>

<template>
  <div class="game-round flex flex-col items-center gap-6 px-[min(1rem,16px)] py-8">
    <!-- Pre-reveal: Host sees category, others wait -->
    <template v-if="!round?.revealed">
      <div v-if="isReader" class="flex w-full flex-col items-center gap-6 text-center">
        <p class="uppercase tracking-wide text-muted">{{ t('blackout.round.youAreHost') }}</p>
        <div
          class="rounded-lg border-2 border-blackout max-w-full bg-elevated px-[min(3rem,48px)] py-8 text-center"
        >
          <span
            v-if="isCategoryReused"
            class="mb-2 inline-block rounded-pill bg-danger-muted px-3 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide text-danger"
            >{{ t('blackout.round.alreadyPlayed') }}</span
          >
          <p class="mb-2 text-2xl text-foreground">{{ round?.category?.name }}</p>
          <p class="mb-1 text-blackout-text">{{ taskText }}</p>
          <p v-if="round?.letter" class="text-6xl font-black text-blackout-text">
            {{ round?.letter }}
          </p>
        </div>
        <button
          class="ui-btn-primary btn-blackout max-w-full px-[min(3rem,48px)] py-4 text-2xl btn-blackout-hover"
          @click="$emit('reveal')"
        >
          {{ t('blackout.round.reveal') }}
        </button>
        <button class="ui-btn-secondary" @click="$emit('reroll')">
          {{ t('blackout.round.reroll') }}
        </button>
        <button v-if="canSkip" class="btn-skip ui-btn-ghost mt-4" @click="$emit('skip')">
          {{ t('blackout.round.skip') }}
        </button>
        <p class="text-sm text-muted-foreground">{{ t('blackout.round.revealHint') }}</p>
      </div>
      <div v-else class="flex w-full flex-col items-center gap-6 text-center">
        <p class="uppercase tracking-wide text-muted">{{ t('blackout.round.waitingForReveal') }}</p>
        <p class="max-w-full text-xl font-semibold text-blackout-text">
          {{
            t('blackout.round.hostName', {
              name: store.room?.players.find((p) => p.id === round?.readerId)?.name,
            })
          }}
        </p>
        <button v-if="canSkip" class="btn-skip ui-btn-ghost" @click="$emit('skip')">
          {{ t('blackout.round.skip') }}
        </button>
      </div>
    </template>

    <!-- Post-reveal: Host picks the winner -->
    <template v-else>
      <div class="flex w-full flex-col items-center gap-6 text-center">
        <div class="text-center">
          <span
            v-if="isCategoryReused"
            class="mb-2 inline-block rounded-pill bg-danger-muted px-3 py-0.5 text-[0.7rem] font-bold uppercase tracking-wide text-danger"
            >{{ t('blackout.round.alreadyPlayed') }}</span
          >
          <p class="mb-2 text-2xl text-foreground">{{ round?.category?.name }}</p>
          <p class="mb-1 text-blackout-text">{{ taskText }}</p>
          <p
            v-if="round?.letter"
            class="text-7xl font-black text-blackout-text"
            style="text-shadow: 0 0 30px rgba(139, 92, 246, 0.4)"
          >
            {{ round?.letter }}
          </p>
        </div>

        <div v-if="isReader" class="w-full max-w-[min(92vw,560px)]">
          <h3 class="mb-2 text-center text-muted">{{ t('blackout.round.whoCorrect') }}</h3>
          <div
            v-for="player in selectablePlayers"
            :key="player.id"
            class="mb-2 flex flex-wrap items-center gap-3 rounded-md bg-elevated p-4 text-left"
          >
            <span
              class="min-w-0 flex-[1_1_7rem] text-2xl wrap-anywhere text-foreground sm:text-xl"
              >{{ player.name }}</span
            >
            <button
              class="inline-flex items-center justify-center gap-2 rounded-lg bg-success px-4 py-2.5 font-semibold text-canvas transition-all hover:opacity-90 cursor-pointer select-none"
              @click="$emit('selectWinner', player.id)"
            >
              {{ t('blackout.round.correct') }}
            </button>
          </div>
        </div>
        <p v-else class="text-sm text-muted-foreground">
          {{ t('blackout.round.speakUp') }}
        </p>

        <!-- Host controls -->
        <div v-if="isReader || canSkip" class="mt-4 flex flex-col items-center gap-3">
          <button v-if="isReader" class="ui-btn-secondary" @click="$emit('reroll')">
            {{ t('blackout.round.reroll') }}
          </button>
          <button v-if="canSkip" class="btn-skip ui-btn-ghost" @click="$emit('skip')">
            {{ t('blackout.round.skip') }}
          </button>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.btn-blackout {
  background: var(--color-blackout-hover);
  color: white;
}
.btn-blackout-hover:hover:not(:disabled) {
  background: #6d28d9;
}
.border-blackout-active {
  border-color: var(--color-blackout);
}
.focus-border-blackout-active:focus {
  border-color: var(--color-blackout);
}
</style>
