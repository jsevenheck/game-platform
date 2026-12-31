<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { PlayerView } from '@shared/types';
import { useGameStore } from '../stores/game';

const { t } = useI18n();
const store = useGameStore();
const isUndercover = computed(() => store.room?.mode === 'undercover');

const emit = defineEmits<{
  submitDescription: [description: string];
  skipDescriptionTurn: [];
}>();

const description = ref('');
const error = ref('');

const orderedPlayers = computed(() => {
  if (!store.room) {
    return [];
  }

  const playersById = new Map(store.room.players.map((player) => [player.id, player]));
  return store.room.descriptionOrder
    .map((playerId) => playersById.get(playerId))
    .filter((player): player is PlayerView => Boolean(player));
});
const myDescription = computed(() =>
  store.playerId && store.room?.descriptions ? store.room.descriptions[store.playerId] : undefined
);
const wasSkipped = computed(() => myDescription.value === '');
const currentDescriber = computed(
  () =>
    store.room?.players.find(
      (player: PlayerView) => player.id === store.room?.currentDescriberId
    ) ?? null
);
const isMyTurn = computed(() => store.room?.currentDescriberId === store.playerId);

watch(
  () => store.room?.currentDescriberId,
  (currentDescriberId) => {
    if (currentDescriberId === store.playerId) {
      error.value = '';
      description.value = '';
    }
  }
);

function handleSubmit() {
  const trimmed = description.value.trim();
  if (!trimmed) {
    error.value = t('imposter.description.errorEmpty');
    return;
  }
  if (trimmed.length > 30) {
    error.value = t('imposter.description.errorLength', { max: 30 });
    return;
  }
  error.value = '';
  emit('submitDescription', trimmed);
}
</script>

<template>
  <div
    class="description-phase flex flex-col items-center gap-6 px-[min(1rem,16px)] py-8 min-h-dvh bg-linear-to-br from-imposter-gradient-1 via-imposter-gradient-2 to-imposter-gradient-3"
  >
    <div
      class="round-badge bg-imposter-muted text-imposter px-4 py-1.5 rounded-full text-sm font-bold tracking-wide uppercase border border-imposter/30"
    >
      {{ t('imposter.common.round', { round: store.room?.roundNumber }) }}
    </div>

    <!-- Word reveal -->
    <div class="w-full max-w-90 p-5 bg-white/4 border border-white/8 rounded-xl text-center">
      <template v-if="store.myWord">
        <p class="text-muted-foreground text-sm uppercase tracking-[0.15em] mb-2">
          {{
            isUndercover ? t('imposter.description.yourWord') : t('imposter.description.secretWord')
          }}
        </p>
        <h1 class="text-4xl font-black text-success mb-3">{{ store.myWord }}</h1>
        <p v-if="isUndercover" class="text-muted text-sm" data-testid="imposter-undercover-hint">
          {{ t('imposter.description.undercoverHint') }}
        </p>
        <p
          v-else
          class="role-badge civilian inline-block px-3 py-1 rounded-lg text-sm font-semibold bg-success-muted text-success border border-success/30"
        >
          {{ t('imposter.description.civilian') }}
        </p>
      </template>
      <template v-else>
        <p class="text-muted-foreground text-sm uppercase tracking-[0.15em] mb-2">
          {{ t('imposter.description.yourRole') }}
        </p>
        <h1 class="text-4xl font-black text-danger mb-3">???</h1>
        <p
          class="role-badge imposter inline-block px-3 py-1 rounded-lg text-sm font-semibold bg-danger-muted text-danger border border-danger/30"
        >
          {{ t('imposter.description.imposter') }}
        </p>
        <p class="text-muted text-sm mt-2">{{ t('imposter.description.blendIn') }}</p>
      </template>
    </div>

    <!-- Turn card -->
    <div class="w-full max-w-90 p-5 bg-white/4 border border-white/8 rounded-xl">
      <p class="text-muted-foreground text-sm uppercase tracking-[0.15em] mb-2">
        {{ t('imposter.description.currentTurn') }}
      </p>
      <h2 class="text-foreground text-xl font-bold mb-1">
        {{ currentDescriber?.name ?? t('imposter.description.waiting') }}
      </h2>
      <p class="text-muted text-sm">
        {{
          isMyTurn
            ? t('imposter.description.yourTurn')
            : currentDescriber
              ? t('imposter.description.waitingFor', { name: currentDescriber.name })
              : t('imposter.description.preparing')
        }}
      </p>
      <button
        v-if="store.isHost && store.room?.currentDescriberId"
        class="ui-btn-secondary mt-3 hover-border-imposter hover-text-imposter"
        @click="$emit('skipDescriptionTurn')"
      >
        {{ t('imposter.description.skipTurn') }}
      </button>
    </div>

    <!-- Description input -->
    <div v-if="isMyTurn" class="w-full max-w-90">
      <label for="imposter-description" class="text-muted text-sm block mb-2">
        {{
          store.myWord
            ? t('imposter.description.labelCivilian')
            : t('imposter.description.labelImposter')
        }}
      </label>
      <div class="flex flex-wrap gap-2">
        <input
          id="imposter-description"
          v-model="description"
          type="text"
          :placeholder="
            store.myWord
              ? t('imposter.description.placeholderCivilian')
              : t('imposter.description.placeholderImposter')
          "
          maxlength="30"
          class="ui-input bg-white-5 border-white-10 focus-border-imposter min-w-0 flex-[1_1_8rem]"
          @keyup.enter="handleSubmit"
        />
        <button
          id="btn-submit-description"
          class="ui-btn-primary btn-imposter btn-imposter-hover"
          @click="handleSubmit"
        >
          {{ t('imposter.description.submit') }}
        </button>
      </div>
      <p
        class="text-xs text-right mt-1 font-mono-num"
        :class="description.length > 25 ? 'text-imposter' : 'text-muted-foreground'"
      >
        {{ description.length }}/30
      </p>
      <p v-if="error" role="alert" class="text-danger text-xs mt-1">{{ error }}</p>
    </div>

    <!-- Submitted notice -->
    <div
      v-else-if="store.hasSubmittedDescription"
      class="w-full max-w-90 p-5 bg-white/4 border border-white/8 rounded-xl text-center"
    >
      <p class="text-success font-semibold">
        {{ wasSkipped ? t('imposter.description.skipped') : t('imposter.description.submitted') }}
      </p>
    </div>

    <!-- Clue board -->
    <div class="w-full max-w-90 p-5 bg-white/4 border border-white/8 rounded-xl">
      <h3 class="text-foreground text-base mb-3">{{ t('imposter.description.board') }}</h3>
      <div class="flex flex-col gap-2">
        <div
          v-for="player in orderedPlayers"
          :key="player.id"
          class="flex flex-col gap-0.5 px-3.5 py-3 rounded-lg bg-white/3 border border-white/6"
          :class="{
            'border-imposter/35! bg-imposter/8!': player.id === store.room?.currentDescriberId,
          }"
        >
          <span class="text-muted text-xs font-semibold">{{ player.name }}</span>
          <span class="text-foreground text-base min-h-[1.2rem]">
            {{
              store.room?.descriptions?.[player.id] === ''
                ? t('imposter.description.skippedByHost')
                : (store.room?.descriptions?.[player.id] ?? '...')
            }}
          </span>
        </div>
      </div>
    </div>

    <!-- Progress -->
    <div class="w-full max-w-90 p-5 bg-white/4 border border-white/8 rounded-xl">
      <h3 class="text-foreground text-base mb-3">{{ t('imposter.description.progress') }}</h3>
      <div class="ui-progress-track">
        <div
          class="ui-progress-fill btn-imposter"
          :style="{
            transform: `scaleX(${(store.room?.submittedDescriptionIds.length ?? 0) / (orderedPlayers.length || 1)})`,
          }"
        ></div>
      </div>
      <p class="text-muted text-sm mt-2">
        {{
          t('imposter.description.submittedCount', {
            count: store.room?.submittedDescriptionIds.length ?? 0,
            total: orderedPlayers.length,
          })
        }}
      </p>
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
