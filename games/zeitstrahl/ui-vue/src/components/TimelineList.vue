<script setup lang="ts">
import { useYear } from '../composables/useYear';

/** The events from old to new. The `gap` slot sits before every event and at the end. */
defineProps<{
  events: readonly { year: number; text: string }[];
  /** Position of the event to highlight. */
  newIndex?: number;
}>();
const { formatYear } = useYear();
</script>
<template>
  <ol class="timeline" data-testid="zeitstrahl-timeline">
    <template v-for="(event, index) in events" :key="event.year">
      <li v-if="$slots.gap" class="gap"><slot name="gap" :index="index" /></li>
      <li
        class="event"
        :class="{ 'event--new': index === newIndex }"
        data-testid="zeitstrahl-event"
      >
        <strong class="year tabular-nums">{{ formatYear(event.year) }}</strong>
        <span class="text">{{ event.text }}</span>
      </li>
    </template>
    <li v-if="$slots.gap" class="gap"><slot name="gap" :index="events.length" /></li>
  </ol>
</template>

<style scoped>
.timeline {
  position: relative;
  display: grid;
  gap: 0.375rem;
  padding-left: 1.25rem;
}
.timeline::before {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0.3125rem;
  width: 2px;
  background: linear-gradient(var(--color-border-strong), var(--color-zeitstrahl));
  content: '';
}
.gap:empty {
  display: none;
}
.event {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.75rem;
  min-width: 0;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
}
.event::before {
  position: absolute;
  top: 1rem;
  left: -1.25rem;
  width: 0.75rem;
  height: 0.75rem;
  border-radius: 50%;
  background: var(--color-zeitstrahl);
  content: '';
}
.event--new {
  border-color: var(--color-zeitstrahl);
  background: var(--color-zeitstrahl-muted);
}
.year {
  flex: none;
  color: var(--color-zeitstrahl);
}
.text {
  flex: 1 1 9rem;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
