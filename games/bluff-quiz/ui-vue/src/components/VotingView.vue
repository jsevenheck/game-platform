<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';

const props = defineProps<{ room: RoomView; pending: boolean }>();
const { t } = useI18n();
const emit = defineEmits<{ submit: [optionId: string] }>();
const selected = ref('');

function submit() {
  if (selected.value && !props.pending) emit('submit', selected.value);
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="bluff-quiz-voting"
    aria-labelledby="bluff-quiz-voting-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('bluff-quiz.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <h2
      id="bluff-quiz-voting-title"
      class="mt-2 text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ room.question }}
    </h2>
    <form class="mt-5" @submit.prevent="submit">
      <fieldset :disabled="pending">
        <legend class="ui-section-label">{{ t('bluff-quiz.voting.legend') }}</legend>
        <div class="options mt-2">
          <label
            v-for="option in room.options"
            :key="option.id"
            class="option"
            :class="{
              'option--own': option.id === room.me.ownOptionId,
              'option--selected': option.id === selected,
            }"
            data-testid="bluff-quiz-option"
          >
            <input
              v-model="selected"
              type="radio"
              name="bluff-quiz-option"
              :value="option.id"
              :disabled="option.id === room.me.ownOptionId"
            />
            <span class="option-body">
              <span class="option-text">{{ option.text }}</span>
              <span v-if="option.id === room.me.ownOptionId" class="ui-badge">{{
                t('bluff-quiz.voting.ownBluff')
              }}</span>
            </span>
          </label>
        </div>
      </fieldset>
      <button
        class="ui-btn-primary mt-4"
        type="submit"
        :disabled="!selected || pending"
        data-testid="bluff-quiz-vote-submit"
      >
        {{ pending ? t('bluff-quiz.voting.saving') : t('bluff-quiz.voting.submit') }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.options {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr));
  gap: 0.625rem;
}
.option {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  min-height: 3.25rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
  cursor: pointer;
}
/* Touch screens keep the hover state after a tap, which looks like a selection. */
@media (hover: hover) {
  .option:hover:not(.option--own) {
    border-color: var(--color-bluff-quiz);
  }
}
.option:focus-within {
  outline: 2px solid var(--color-bluff-quiz);
  outline-offset: 2px;
}
.option--selected {
  border-color: var(--color-bluff-quiz);
  background: var(--color-bluff-quiz-muted);
}
.option--own {
  cursor: not-allowed;
  border-style: dashed;
  color: var(--color-muted-foreground);
}
.option input {
  flex: none;
  width: 1.125rem;
  height: 1.125rem;
  accent-color: var(--color-bluff-quiz);
}
.option-body {
  display: flex;
  flex: 1;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.75rem;
  min-width: 0;
}
/* Same casing for everything, so spelling habits do not expose the real answer. */
.option-text {
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
  text-transform: uppercase;
}
</style>
