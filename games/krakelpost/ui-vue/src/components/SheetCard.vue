<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { SheetView } from '@shared/types';
import DrawingImage from './DrawingImage.vue';

const props = defineProps<{ sheet: SheetView; isFirst: boolean }>();
const { t } = useI18n();
const caption = computed(() => {
  const { authorName: name, kind } = props.sheet;
  if (name === null) return t('krakelpost.sheet.byGame');
  if (props.isFirst) return t('krakelpost.sheet.wrote', { name });
  return t(kind === 'text' ? 'krakelpost.sheet.described' : 'krakelpost.sheet.drew', { name });
});
</script>
<template>
  <article class="sheet" :class="`sheet--${sheet.kind}`" data-testid="krakelpost-sheet">
    <p class="text-sm text-muted-foreground">{{ caption }}</p>
    <p v-if="sheet.kind === 'text'" class="mt-1 text-xl font-semibold">{{ sheet.text }}</p>
    <DrawingImage v-else class="mt-2" :strokes="sheet.strokes" :label="caption" />
  </article>
</template>

<style scoped>
.sheet {
  min-width: 0;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
  overflow-wrap: anywhere;
}
.sheet--text {
  border-color: var(--color-krakelpost);
  background: var(--color-krakelpost-muted);
}
</style>
