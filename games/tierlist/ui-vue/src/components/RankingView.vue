<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import SkipWaiting from '@platform/components/SkipWaiting.vue';
import type { RoomView } from '@shared/types';
import { MIN_LISTS_TO_SKIP } from '@shared/constants';
import { readTierList } from '@shared/rules';
import { useDraft } from '../composables/useDraft';
import TierBoard from './TierBoard.vue';

const props = defineProps<{
  room: RoomView;
  isHost: boolean;
  pending: boolean;
  skipPending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ submit: [list: number[]]; skip: [] }>();

const items = computed(() => props.room.topic?.items ?? []);
// The parent remounts this view for every round.
const draft = useDraft(`${props.room.roomCode}:${props.room.currentRound}`, props.room.me.list);

const firstOpen = () => {
  const index = draft.value.indexOf(null);
  return index === -1 ? null : index;
};
/** The item the next tap on a tier places. */
const current = ref<number | null>(firstOpen());
const currentName = computed(() => (current.value === null ? '' : items.value[current.value]!));

const open = computed(() => draft.value.flatMap((tier, index) => (tier === null ? [index] : [])));
const inTier = (tier: number) =>
  draft.value.flatMap((value, index) => (value === tier ? [index] : []));
const complete = computed(() => readTierList(draft.value));
const submitted = computed(() => props.room.me.list);
const isUpToDate = computed(
  () => submitted.value !== null && submitted.value.every((tier, i) => tier === draft.value[i])
);

function place(tier: number) {
  if (current.value === null) return;
  draft.value[current.value] = tier;
  current.value = firstOpen();
}
function select(index: number) {
  current.value = current.value === index ? firstOpen() : index;
}
function submit() {
  if (complete.value && !isUpToDate.value) emit('submit', complete.value);
}
// A different device may have handed in the list; show that one if nothing is placed here.
watch(submitted, (list) => {
  if (list && draft.value.every((tier) => tier === null)) {
    draft.value = [...list];
    current.value = null;
  }
});

const done = computed(() => props.room.players.filter((player) => player.isDone));
const missingNames = computed(() =>
  props.room.players
    .filter((player) => !player.isDone && player.connected)
    .map((player) => player.name)
);
const canSkip = computed(() => props.isHost && done.value.length >= MIN_LISTS_TO_SKIP);
</script>
<template>
  <section class="ui-panel" data-testid="tierlist-ranking" aria-labelledby="tierlist-topic">
    <p class="text-sm text-muted-foreground">
      {{ t('tierlist.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <h2 id="tierlist-topic" class="topic mt-1 font-semibold" data-phase-focus tabindex="-1">
      {{ room.topic?.title }}
    </h2>

    <div class="current mt-3" role="status" data-testid="tierlist-current">
      <template v-if="current !== null">
        <strong class="current-name">{{ currentName }}</strong>
        <span class="text-sm text-muted-foreground">{{ t('tierlist.ranking.tapTier') }}</span>
      </template>
      <span v-else>{{
        isUpToDate ? t('tierlist.ranking.submitted') : t('tierlist.ranking.allPlaced')
      }}</span>
    </div>

    <TierBoard
      v-slot="{ tier }"
      class="mt-3"
      :label-for="
        current === null
          ? undefined
          : (name) => t('tierlist.ranking.placeIn', { item: currentName, tier: name })
      "
      @pick="place"
    >
      <button
        v-for="index in inTier(tier)"
        :key="index"
        class="chip"
        :class="{ 'chip--current': index === current }"
        type="button"
        :aria-pressed="index === current"
        data-testid="tierlist-item"
        @click.stop="select(index)"
      >
        {{ items[index] }}
      </button>
    </TierBoard>

    <div v-if="open.length" class="mt-4">
      <h3 class="ui-section-label">{{ t('tierlist.ranking.open', { n: open.length }) }}</h3>
      <div class="tray mt-2">
        <button
          v-for="index in open"
          :key="index"
          class="chip"
          :class="{ 'chip--current': index === current }"
          type="button"
          :aria-pressed="index === current"
          data-testid="tierlist-item"
          @click="select(index)"
        >
          {{ items[index] }}
        </button>
      </div>
    </div>

    <button
      v-if="!isUpToDate"
      class="ui-btn-primary ui-btn-lg mt-4"
      type="button"
      data-testid="tierlist-submit"
      :disabled="!complete || pending"
      @click="submit"
    >
      {{ submitted ? t('tierlist.ranking.resubmit') : t('tierlist.ranking.submit') }}
    </button>
    <p class="mt-4 text-center font-semibold" aria-live="polite">
      {{
        t('tierlist.ranking.progress', {
          done: done.length,
          total: done.length + missingNames.length,
        })
      }}
    </p>
    <SkipWaiting
      v-if="submitted"
      class="mt-1 text-center"
      :names="missingNames"
      :can-skip="canSkip"
      :help="t('tierlist.ranking.skipHelp')"
      :pending="skipPending"
      test-id="tierlist-skip"
      @skip="emit('skip')"
    />
  </section>
</template>

<style scoped>
.topic {
  font-size: clamp(1.375rem, 5vw, 2rem);
  line-height: 1.25;
}
.current {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 4.25rem;
  padding: 0.5rem 0.875rem;
  border-left: 4px solid var(--color-tierlist);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-tierlist-muted);
}
.current-name {
  font-size: 1.25rem;
  line-height: 1.3;
}
.tray {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}
.chip {
  min-width: 0;
  min-height: 2.5rem;
  max-width: 100%;
  padding: 0.25rem 0.625rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-elevated);
  font-weight: 600;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.chip--current {
  border-color: var(--color-tierlist);
  box-shadow: inset 0 0 0 1px var(--color-tierlist);
}
.chip:focus-visible {
  outline: 2px solid var(--color-tierlist);
  outline-offset: 2px;
}
</style>
