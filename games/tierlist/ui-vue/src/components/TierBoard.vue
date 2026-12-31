<script setup lang="ts">
import { TIERS } from '@shared/constants';

/** The five rows from S to D. The content of a row comes from the default slot. */
defineProps<{
  /** Turns the tier letters into buttons, e.g. “Place Pineapple in tier S”. */
  labelFor?: (tier: string) => string;
}>();
const emit = defineEmits<{ pick: [tier: number] }>();
</script>
<template>
  <div class="board">
    <!-- The whole row is a big tap target; keyboard and screen reader use the letter. -->
    <div
      v-for="(name, tier) in TIERS"
      :key="name"
      class="row"
      :class="[`row--${name.toLowerCase()}`, { 'row--active': labelFor }]"
      :data-testid="`tierlist-row-${name}`"
      @click="labelFor && emit('pick', tier)"
    >
      <button
        v-if="labelFor"
        class="letter"
        type="button"
        :aria-label="labelFor(name)"
        :data-testid="`tierlist-tier-${name}`"
        @click.stop="emit('pick', tier)"
      >
        {{ name }}
      </button>
      <strong v-else class="letter">{{ name }}</strong>
      <div class="chips">
        <slot :tier="tier" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.board {
  display: grid;
  gap: 0.375rem;
}
.row {
  --tier: #60a5fa;
  display: flex;
  min-width: 0;
  min-height: 3.25rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
  overflow: hidden;
}
.row--s {
  --tier: #f87171;
}
.row--a {
  --tier: #fb923c;
}
.row--b {
  --tier: #facc15;
}
.row--c {
  --tier: #4ade80;
}
.row--active {
  border-color: var(--color-border-strong);
  cursor: pointer;
}
.letter {
  display: grid;
  flex: none;
  place-items: center;
  width: min(3.25rem, 56px);
  color: #111118;
  background: var(--tier);
  font-size: min(1.375rem, 32px);
  font-weight: 800;
}
button.letter {
  cursor: pointer;
}
button.letter:focus-visible {
  outline: 3px solid var(--color-foreground);
  outline-offset: -4px;
}
@media (hover: hover) {
  .row--active:hover {
    border-color: var(--tier);
  }
}
.chips {
  display: flex;
  flex: 1 1 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.375rem;
  min-width: 0;
  padding: 0.375rem;
}
</style>
