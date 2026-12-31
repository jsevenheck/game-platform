<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import SkipWaiting from '@platform/components/SkipWaiting.vue';
import { createNumberFormat } from '../lib/numberFormat';

defineProps<{
  submitted: number;
  total: number;
  myGuess: number | null;
  missingNames: string[];
  canSkip: boolean;
  pending: boolean;
}>();
const emit = defineEmits<{ skip: [] }>();

const { t, locale } = useI18n();
const numberFormatter = computed(() => createNumberFormat(locale.value));
</script>

<template>
  <section
    class="ui-panel text-center"
    data-testid="estimate-waiting"
    aria-labelledby="estimate-waiting-title"
  >
    <h2 id="estimate-waiting-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('estimate.waiting.saved') }}
    </h2>
    <p v-if="myGuess !== null" class="mt-2">
      {{ t('estimate.waiting.yourGuess') }} <strong>{{ numberFormatter.format(myGuess) }}</strong>
    </p>
    <p class="mt-4 text-2xl font-semibold" aria-live="polite">{{ submitted }} / {{ total }}</p>
    <p class="text-muted-foreground mt-1">
      {{ t('estimate.waiting.connectedGuessed') }}
    </p>
    <SkipWaiting
      class="mt-3"
      :names="missingNames"
      :can-skip="canSkip"
      :help="t('estimate.waiting.skipHelp')"
      :pending="pending"
      test-id="estimate-skip"
      @skip="emit('skip')"
    />
  </section>
</template>
