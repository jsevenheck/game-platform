<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import SkipWaiting from '@platform/components/SkipWaiting.vue';
import type { RoomView } from '@shared/types';
import { useCountdown } from '../composables/useCountdown';
import { useYear } from '../composables/useYear';
import TimelineList from './TimelineList.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  deadlineAt: number | null;
  pending: boolean;
  skipPending: boolean;
}>();
const { t } = useI18n();
const { gapLabel } = useYear();
const emit = defineEmits<{ place: [gap: number, confirmed: boolean]; skip: [] }>();

const secondsLeft = useCountdown(() => props.deadlineAt);
const isLow = computed(() => secondsLeft.value !== null && secondsLeft.value <= 10);

/** Shown at once after a tap; the server view takes over when the request is done. */
const tapped = ref<number | null>(null);
const selected = computed(() => tapped.value ?? props.room.me.gap);
watch(
  () => props.pending,
  (pending) => {
    if (!pending) tapped.value = null;
  }
);
const isConfirmed = computed(
  () =>
    tapped.value === null &&
    (props.room.players.find((player) => player.id === props.myId)?.isDone ?? false)
);

const done = computed(() => props.room.players.filter((player) => player.isDone));
const missingNames = computed(() =>
  props.room.players
    .filter((player) => !player.isDone && player.connected)
    .map((player) => player.name)
);

const confirmButton = ref<HTMLButtonElement | null>(null);
async function pick(gap: number) {
  if (props.pending || gap === selected.value) return;
  tapped.value = gap;
  emit('place', gap, false);
  await nextTick();
  confirmButton.value?.scrollIntoView({ block: 'nearest' });
}
</script>
<template>
  <section class="ui-panel" data-testid="zeitstrahl-placing" aria-labelledby="zeitstrahl-event">
    <div class="event-card">
      <div class="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
        <span class="text-muted-foreground">
          {{ t('zeitstrahl.progress', { round: room.currentRound, total: room.totalRounds }) }} ·
          {{
            t('zeitstrahl.placing.progress', {
              done: done.length,
              total: done.length + missingNames.length,
            })
          }}
        </span>
        <strong
          v-if="secondsLeft !== null"
          class="tabular-nums"
          :class="{ 'text-warning': isLow }"
          role="timer"
          data-testid="zeitstrahl-time"
          >{{ t('zeitstrahl.seconds', { n: secondsLeft }) }}</strong
        >
      </div>
      <h2 id="zeitstrahl-event" class="event-text font-semibold" data-phase-focus tabindex="-1">
        {{ room.eventText }}
      </h2>
    </div>

    <p class="mt-3 text-muted-foreground" role="status" data-testid="zeitstrahl-status">
      {{
        isConfirmed
          ? t('zeitstrahl.placing.confirmed', { gap: gapLabel(room.timeline, selected!) })
          : selected === null
            ? t('zeitstrahl.placing.hint')
            : t('zeitstrahl.placing.picked', { gap: gapLabel(room.timeline, selected) })
      }}
    </p>
    <SkipWaiting
      v-if="isConfirmed"
      class="mt-2"
      :names="missingNames"
      :can-skip="isHost"
      :help="t('zeitstrahl.placing.skipHelp')"
      :pending="skipPending"
      test-id="zeitstrahl-skip"
      @skip="emit('skip')"
    />

    <TimelineList class="mt-4" :events="room.timeline">
      <template #gap="{ index }">
        <button
          class="gap-button"
          :class="{ 'gap-button--selected': index === selected }"
          type="button"
          :aria-pressed="index === selected"
          data-testid="zeitstrahl-gap"
          @click="pick(index)"
        >
          <span v-if="index === selected && isConfirmed" aria-hidden="true">✓ </span
          >{{ gapLabel(room.timeline, index) }}
        </button>
        <button
          v-if="index === selected && !isConfirmed"
          :ref="(element) => (confirmButton = element as HTMLButtonElement | null)"
          class="confirm ui-btn-primary mt-2"
          type="button"
          data-testid="zeitstrahl-confirm"
          :disabled="pending"
          @click="emit('place', index, true)"
        >
          {{ t('zeitstrahl.placing.confirm') }}
        </button>
      </template>
    </TimelineList>
  </section>
</template>

<style scoped>
/* The event stays in view while the player scrolls through a long timeline, below
   the fixed platform buttons. Low screens need the space for the timeline instead. */
@media (min-height: 30rem) {
  .event-card {
    position: sticky;
    z-index: 2;
    top: max(3.5rem, 56px);
  }
}
.event-card {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-zeitstrahl);
  border-radius: var(--radius-md, 0.5rem);
  background:
    linear-gradient(var(--color-zeitstrahl-muted), var(--color-zeitstrahl-muted)),
    var(--color-panel);
}
.event-text {
  font-size: clamp(1.125rem, 4.5vw, 1.625rem);
  line-height: 1.3;
}
.gap-button {
  width: 100%;
  min-height: 2.75rem;
  padding: 0.25rem 0.75rem;
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  color: var(--color-muted-foreground);
  overflow-wrap: anywhere;
  cursor: pointer;
}
/* Leaves some air when the button is scrolled into view. */
.confirm {
  scroll-margin-bottom: 1rem;
}
@media (hover: hover) {
  .gap-button:hover {
    border-color: var(--color-zeitstrahl);
  }
}
.gap-button:focus-visible {
  outline: 2px solid var(--color-zeitstrahl);
  outline-offset: 2px;
}
.gap-button--selected {
  border: 2px solid var(--color-zeitstrahl);
  color: var(--color-foreground);
  background: var(--color-zeitstrahl-muted);
  font-weight: 700;
}
</style>
