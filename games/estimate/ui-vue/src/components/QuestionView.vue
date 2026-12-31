<script setup lang="ts">
import { ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { parseNumber } from '../lib/numberFormat';

const props = defineProps<{
  question: string;
  round: number;
  totalRounds: number;
  pending: boolean;
}>();

const { t, locale } = useI18n();
const emit = defineEmits<{ submit: [guess: number] }>();
const input = ref('');
const field = ref<HTMLInputElement | null>(null);
const validationError = ref('');

/** The number pad of the iPhone has no minus key. */
function toggleSign() {
  const text = input.value.trim();
  input.value = /^[-−–]/u.test(text) ? text.slice(1) : `-${text}`;
  field.value?.focus();
}

function parseAndSubmit() {
  if (props.pending) return;
  validationError.value = '';
  if (input.value.trim() === '') {
    validationError.value = t('estimate.question.errorEmpty');
    return;
  }
  const num = parseNumber(input.value, locale.value);
  if (!Number.isFinite(num) || Math.abs(num) > 1e9) {
    validationError.value = t('estimate.question.errorRange');
    return;
  }
  emit('submit', num);
}
</script>

<template>
  <section
    class="ui-panel"
    data-testid="estimate-question"
    aria-labelledby="estimate-question-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('estimate.question.round', { round, total: totalRounds }) }}
    </p>
    <h2
      id="estimate-question-title"
      class="mt-2 text-xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ question }}
    </h2>
    <form class="mt-4" novalidate @submit.prevent="parseAndSubmit">
      <label class="ui-section-label" for="estimate-guess">
        {{ t('estimate.question.yourGuess') }}
      </label>
      <div class="entry">
        <button
          class="ui-btn-secondary sign"
          type="button"
          :disabled="pending"
          :aria-label="t('estimate.question.toggleSign')"
          :title="t('estimate.question.toggleSign')"
          data-testid="estimate-guess-sign"
          @pointerdown.prevent
          @click="toggleSign"
        >
          ±
        </button>
        <input
          id="estimate-guess"
          ref="field"
          v-model="input"
          class="ui-input"
          type="text"
          maxlength="24"
          inputmode="decimal"
          autocomplete="off"
          :disabled="pending"
          :aria-invalid="validationError ? 'true' : 'false'"
          aria-describedby="estimate-guess-help estimate-guess-error"
          data-testid="estimate-guess-input"
          :placeholder="t('estimate.question.placeholder')"
        />
      </div>
      <p id="estimate-guess-help" class="text-sm text-muted-foreground mt-1">
        {{ t('estimate.question.help') }}
      </p>
      <p
        v-if="validationError"
        id="estimate-guess-error"
        class="text-sm text-danger mt-1"
        role="alert"
      >
        {{ validationError }}
      </p>
      <button
        class="ui-btn-primary mt-3"
        type="submit"
        :disabled="pending"
        data-testid="estimate-guess-submit"
      >
        {{ pending ? t('estimate.question.submitting') : t('estimate.question.submit') }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.entry {
  display: flex;
  gap: 0.5rem;
}
.entry input {
  flex: 1 1 auto;
  min-width: 0;
}
.sign {
  flex: none;
  padding-inline: 1rem;
  font-size: 1.25rem;
}
</style>
