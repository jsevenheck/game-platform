<script setup lang="ts">
import { useId } from 'vue';
import { useI18n } from 'vue-i18n';

/** Names who a phase still waits for and lets the host move on without them. */
defineProps<{
  /** Players who have not acted yet. */
  names: string[];
  /** Host and enough others are done; the server checks the same. */
  canSkip: boolean;
  /** What moving on means for the players who are left out. */
  help: string;
  pending?: boolean;
  testId?: string;
}>();
const emit = defineEmits<{ skip: [] }>();
const { t } = useI18n();
const helpId = useId();
</script>

<template>
  <div v-if="names.length" class="skip-waiting">
    <p class="text-muted-foreground" aria-live="polite">
      {{ t('skipWaiting.waitingFor', { names: names.join(', ') }) }}
    </p>
    <template v-if="canSkip">
      <button
        class="ui-btn-secondary mt-3"
        type="button"
        :disabled="pending"
        :aria-describedby="helpId"
        :data-testid="testId"
        @click="emit('skip')"
      >
        {{
          names.length === 1
            ? t('skipWaiting.buttonOne', { name: names[0] })
            : t('skipWaiting.button')
        }}
      </button>
      <p :id="helpId" class="mt-2 text-sm text-muted-foreground">{{ help }}</p>
    </template>
  </div>
</template>

<style scoped>
.skip-waiting {
  overflow-wrap: anywhere;
}
</style>
