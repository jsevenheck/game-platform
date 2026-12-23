<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { MAX_TEXT_LENGTH } from '@shared/constants';
import { normalizeText } from '@shared/text';
import { useCountdown } from '../composables/useCountdown';
import { useDraft } from '../composables/useDraft';
import DrawingImage from './DrawingImage.vue';
import StepHeader from './StepHeader.vue';

const props = defineProps<{
  room: RoomView;
  deadlineAt: number | null;
  draftId: string;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ submit: [text: string, automatic: boolean] }>();
const text = useDraft(props.draftId, '');
const validationError = ref('');
const ideaIndex = ref(0);

const drawing = computed(() =>
  props.room.task?.kind === 'describe' ? props.room.task.strokes : null
);
const ideas = computed(() => (props.room.task?.kind === 'write' ? props.room.task.ideas : []));

function useIdea() {
  text.value = ideas.value[ideaIndex.value % ideas.value.length] ?? '';
  ideaIndex.value += 1;
  validationError.value = '';
}
function submit() {
  if (props.pending) return;
  const value = normalizeText(text.value);
  validationError.value = value ? '' : t('krakelpost.text.errorEmpty');
  if (value) emit('submit', value, false);
}
const secondsLeft = useCountdown(
  () => props.deadlineAt,
  () => {
    const value = normalizeText(text.value);
    if (value) emit('submit', value, true);
  }
);
</script>
<template>
  <section class="ui-panel" data-testid="krakelpost-text" aria-labelledby="krakelpost-text-title">
    <StepHeader :step="room.step" :total-steps="room.totalSteps" :seconds-left="secondsLeft" />
    <h2
      id="krakelpost-text-title"
      class="mt-2 text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ t(drawing ? 'krakelpost.text.describeTitle' : 'krakelpost.text.writeTitle') }}
    </h2>
    <DrawingImage
      v-if="drawing"
      class="mt-4"
      :strokes="drawing"
      :label="t('krakelpost.text.drawingLabel')"
    />
    <form class="mt-4" novalidate @submit.prevent="submit">
      <label class="ui-section-label" for="krakelpost-text-input">
        {{ t(drawing ? 'krakelpost.text.describeLabel' : 'krakelpost.text.writeLabel') }}
      </label>
      <input
        id="krakelpost-text-input"
        v-model="text"
        class="ui-input"
        type="text"
        :maxlength="MAX_TEXT_LENGTH"
        autocomplete="off"
        enterkeyhint="done"
        :disabled="pending"
        :aria-invalid="validationError ? 'true' : 'false'"
        aria-describedby="krakelpost-text-help krakelpost-text-error"
        :placeholder="
          t(drawing ? 'krakelpost.text.describePlaceholder' : 'krakelpost.text.writePlaceholder')
        "
        data-testid="krakelpost-text-input"
      />
      <p id="krakelpost-text-help" class="mt-2 text-sm text-muted-foreground">
        {{ t(drawing ? 'krakelpost.text.describeHelp' : 'krakelpost.text.writeHelp') }}
      </p>
      <p
        v-if="validationError"
        id="krakelpost-text-error"
        class="mt-1 text-sm text-danger"
        role="alert"
      >
        {{ validationError }}
      </p>
      <div class="mt-4 flex flex-wrap gap-3">
        <button
          class="ui-btn-primary"
          type="submit"
          :disabled="pending"
          data-testid="krakelpost-text-submit"
        >
          {{ pending ? t('krakelpost.saving') : t('krakelpost.submit') }}
        </button>
        <button
          v-if="ideas.length"
          class="ui-btn-secondary"
          type="button"
          :disabled="pending"
          data-testid="krakelpost-idea"
          @click="useIdea"
        >
          {{ t('krakelpost.text.idea') }}
        </button>
      </div>
    </form>
  </section>
</template>
