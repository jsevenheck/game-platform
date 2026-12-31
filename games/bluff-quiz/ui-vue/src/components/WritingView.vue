<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { MAX_BLUFF_LENGTH } from '@shared/constants';
import { parseWholeNumber } from '@shared/rules';

const props = defineProps<{ room: RoomView; pending: boolean }>();
const { t } = useI18n();
const emit = defineEmits<{ submit: [bluff: string] }>();
const isNumbers = computed(() => props.room.mode === 'numbers');
const bluff = ref('');
const validationError = ref('');

function submit() {
  if (props.pending) return;
  const value = bluff.value.trim();
  validationError.value =
    value.length === 0
      ? t('bluff-quiz.writing.errorEmpty')
      : value.length > MAX_BLUFF_LENGTH
        ? t('bluff-quiz.writing.errorLength', { max: MAX_BLUFF_LENGTH })
        : isNumbers.value && parseWholeNumber(value) === null
          ? t('bluff-quiz.writing.errorNumber')
          : '';
  if (!validationError.value) emit('submit', value);
}
</script>
<template>
  <section
    class="ui-panel"
    data-testid="bluff-quiz-writing"
    aria-labelledby="bluff-quiz-writing-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('bluff-quiz.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <h2
      id="bluff-quiz-writing-title"
      class="mt-2 text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ room.question }}
    </h2>
    <form class="mt-5" novalidate @submit.prevent="submit">
      <label class="ui-section-label" for="bluff-quiz-bluff">
        {{ t('bluff-quiz.writing.label') }}
      </label>
      <input
        id="bluff-quiz-bluff"
        v-model="bluff"
        class="ui-input"
        type="text"
        :inputmode="isNumbers ? 'numeric' : 'text'"
        :maxlength="MAX_BLUFF_LENGTH"
        autocomplete="off"
        enterkeyhint="done"
        :disabled="pending"
        :aria-invalid="validationError ? 'true' : 'false'"
        aria-describedby="bluff-quiz-bluff-help bluff-quiz-bluff-error"
        :placeholder="
          t(isNumbers ? 'bluff-quiz.writing.placeholderNumber' : 'bluff-quiz.writing.placeholder')
        "
        data-testid="bluff-quiz-bluff-input"
      />
      <p id="bluff-quiz-bluff-help" class="mt-2 text-sm text-muted-foreground">
        {{ t(isNumbers ? 'bluff-quiz.writing.helpNumber' : 'bluff-quiz.writing.help') }}
      </p>
      <p
        v-if="validationError"
        id="bluff-quiz-bluff-error"
        class="mt-1 text-sm text-danger"
        role="alert"
      >
        {{ validationError }}
      </p>
      <button
        class="ui-btn-primary mt-4"
        type="submit"
        :disabled="pending"
        data-testid="bluff-quiz-bluff-submit"
      >
        {{ pending ? t('bluff-quiz.writing.saving') : t('bluff-quiz.writing.submit') }}
      </button>
    </form>
  </section>
</template>
