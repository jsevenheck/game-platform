<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { MIN_VOTES_TO_SKIP } from '@shared/constants';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  pending: boolean;
  skipPending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ vote: [targetId: string]; skip: [] }>();

/** Shown at once after a tap; the server view takes over when the request is done. */
const tapped = ref<string | null>(null);
const selected = computed(() => tapped.value ?? props.room.me.targetId);
watch(
  () => props.pending,
  (pending) => {
    if (!pending) tapped.value = null;
  }
);

const done = computed(() => props.room.players.filter((player) => player.isDone));
const missing = computed(() =>
  props.room.players.filter((player) => !player.isDone && player.connected)
);
const canSkip = computed(
  () => props.isHost && missing.value.length > 0 && done.value.length >= MIN_VOTES_TO_SKIP
);
const status = computed(() => {
  const target = props.room.players.find((player) => player.id === selected.value);
  if (!target) return t('fingerzeig.voting.pickHint');
  return target.id === props.myId
    ? t('fingerzeig.voting.pickedSelf')
    : t('fingerzeig.voting.picked', { name: target.name });
});

function pick(playerId: string) {
  if (props.pending || playerId === selected.value) return;
  tapped.value = playerId;
  emit('vote', playerId);
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="fingerzeig-voting"
    aria-labelledby="fingerzeig-voting-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('fingerzeig.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <h2
      id="fingerzeig-voting-title"
      class="prompt mt-2 font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ room.prompt }}
    </h2>
    <p class="mt-2 text-muted-foreground" role="status" data-testid="fingerzeig-status">
      {{ status }}
    </p>
    <div class="people mt-5" role="group" :aria-label="t('fingerzeig.voting.legend')">
      <button
        v-for="player in room.players"
        :key="player.id"
        class="person"
        :class="{ 'person--selected': player.id === selected }"
        type="button"
        :aria-pressed="player.id === selected"
        data-testid="fingerzeig-person"
        @click="pick(player.id)"
      >
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span class="person-name">{{ player.name }}</span>
        <span v-if="player.id === myId" class="person-note">{{ t('fingerzeig.you') }}</span>
        <span v-else-if="!player.connected" class="person-note">{{
          t('fingerzeig.voting.offline')
        }}</span>
      </button>
    </div>
    <div class="mt-5 text-center" aria-live="polite">
      <p class="font-semibold">
        {{
          t('fingerzeig.voting.progress', {
            done: done.length,
            total: done.length + missing.length,
          })
        }}
      </p>
      <p v-if="missing.length && room.me.targetId" class="mt-1 text-sm text-muted-foreground">
        {{
          t('fingerzeig.voting.waitingFor', {
            names: missing.map((player) => player.name).join(', '),
          })
        }}
      </p>
    </div>
    <div v-if="canSkip" class="mt-4 text-center">
      <button
        class="ui-btn-secondary"
        type="button"
        :disabled="skipPending"
        aria-describedby="fingerzeig-skip-help"
        data-testid="fingerzeig-skip"
        @click="emit('skip')"
      >
        {{ t('fingerzeig.voting.skip') }}
      </button>
      <p id="fingerzeig-skip-help" class="mt-2 text-sm text-muted-foreground">
        {{ t('fingerzeig.voting.skipHelp') }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.prompt {
  font-size: clamp(1.375rem, 5vw, 2rem);
  line-height: 1.25;
}
.people {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 9.5rem), 1fr));
  gap: 0.625rem;
}
.person {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.625rem;
  min-width: 0;
  min-height: 3.5rem;
  padding: 0.625rem 0.75rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
  text-align: left;
  cursor: pointer;
}
/* Touch screens keep the hover state after a tap, which looks like a selection. */
@media (hover: hover) {
  .person:hover {
    border-color: var(--color-fingerzeig);
  }
}
.person:focus-visible {
  outline: 2px solid var(--color-fingerzeig);
  outline-offset: 2px;
}
.person--selected {
  border-color: var(--color-fingerzeig);
  background: var(--color-fingerzeig-muted);
  box-shadow: inset 0 0 0 1px var(--color-fingerzeig);
}
.person-name {
  flex: 1 1 4rem;
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}
.person-note {
  color: var(--color-muted-foreground);
  font-size: 0.75rem;
}
@media (max-width: 420px) {
  .person .ui-avatar {
    display: none;
  }
}
</style>
