<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RevealView } from '@shared/types';
import SheetCard from './SheetCard.vue';

const props = defineProps<{
  reveal: RevealView;
  owners: string[];
  isHost: boolean;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ next: [] }>();
const list = ref<HTMLElement | null>(null);

const hasMoreSheets = computed(() => props.reveal.sheets.length < props.reveal.totalSheets);
const isLastChain = computed(() => props.reveal.chainIndex >= props.owners.length - 1);
const buttonText = computed(() => {
  if (props.pending) return t('krakelpost.reveal.loading');
  if (hasMoreSheets.value) return t('krakelpost.reveal.nextSheet');
  return t(isLastChain.value ? 'krakelpost.reveal.finish' : 'krakelpost.reveal.nextChain');
});

watch(
  () => props.reveal.sheets.length,
  async () => {
    await nextTick();
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    list.value?.lastElementChild?.scrollIntoView({
      block: 'center',
      behavior: calm ? 'auto' : 'smooth',
    });
  }
);
</script>
<template>
  <section
    class="ui-panel"
    data-testid="krakelpost-reveal"
    aria-labelledby="krakelpost-reveal-title"
  >
    <p class="text-sm text-muted-foreground">
      {{ t('krakelpost.reveal.progress', { chain: reveal.chainIndex + 1, total: owners.length }) }}
    </p>
    <h2
      id="krakelpost-reveal-title"
      class="mt-1 text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ t('krakelpost.reveal.title', { name: owners[reveal.chainIndex] ?? '' }) }}
    </h2>
    <ol ref="list" class="mt-4 grid gap-3" aria-live="polite">
      <li v-for="(sheet, index) in reveal.sheets" :key="index" class="min-w-0">
        <SheetCard :sheet="sheet" :is-first="index === 0" />
      </li>
    </ol>
    <div class="controls mt-4">
      <button
        v-if="isHost"
        class="ui-btn-primary w-full"
        type="button"
        data-testid="krakelpost-next"
        :disabled="pending"
        @click="emit('next')"
      >
        {{ buttonText }}
      </button>
      <p v-else class="text-center text-muted-foreground" role="status">
        {{ t('krakelpost.reveal.waitingForHost') }}
      </p>
    </div>
  </section>
</template>

<style scoped>
/* Stays in reach while the chain grows. */
.controls {
  position: sticky;
  bottom: 0;
  padding-block: 0.75rem;
  background: var(--color-panel);
}
</style>
