<script setup lang="ts">
import { useI18n } from 'vue-i18n';
import type { SheetView } from '@shared/types';
import SheetCard from './SheetCard.vue';

defineProps<{
  owners: string[];
  openChain: { index: number; sheets: SheetView[] } | null;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ browse: [chainIndex: number] }>();
</script>
<template>
  <section
    class="ui-panel"
    data-testid="krakelpost-gameover"
    aria-labelledby="krakelpost-gameover-title"
  >
    <h2
      id="krakelpost-gameover-title"
      class="text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{ t('krakelpost.gameOver.title') }}
    </h2>
    <p class="mt-1 text-muted-foreground">{{ t('krakelpost.gameOver.hint') }}</p>
    <div
      class="mt-4 flex flex-wrap gap-2"
      role="group"
      :aria-label="t('krakelpost.gameOver.chains')"
    >
      <button
        v-for="(owner, index) in owners"
        :key="index"
        class="ui-btn-secondary owner"
        type="button"
        :aria-pressed="openChain?.index === index"
        :disabled="pending"
        data-testid="krakelpost-chain"
        @click="emit('browse', index)"
      >
        {{ owner }}
      </button>
    </div>
    <ol v-if="openChain" class="mt-4 grid gap-3">
      <li
        v-for="(sheet, index) in openChain.sheets"
        :key="`${openChain.index}-${index}`"
        class="min-w-0"
      >
        <SheetCard :sheet="sheet" :is-first="index === 0" />
      </li>
    </ol>
  </section>
</template>

<style scoped>
.owner {
  min-width: 0;
  overflow-wrap: anywhere;
}
.owner[aria-pressed='true'] {
  border-color: var(--color-krakelpost);
  background: var(--color-krakelpost-muted);
}
</style>
