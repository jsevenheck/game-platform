<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps<{ mask: (string | null)[] }>();
const { t } = useI18n();
const LETTER = /[\p{L}\p{N}]/u;
const countLetters = (word: (string | null)[]) =>
  word.filter((char) => char === null || LETTER.test(char)).length;
/** Words wrap as a whole, never in the middle. */
const words = computed(() => {
  const result: (string | null)[][] = [[]];
  for (const char of props.mask) {
    if (char === ' ') result.push([]);
    else result[result.length - 1]!.push(char);
  }
  return result;
});
const spoken = computed(() =>
  t('pinselblitz.guess.maskLabel', {
    count: words.value.map(countLetters).join(' + '),
    letters: props.mask.filter((char) => char && LETTER.test(char)).join(', ') || '–',
  })
);
</script>
<template>
  <p class="mask" data-testid="pinselblitz-mask">
    <span class="sr-only">{{ spoken }}</span>
    <span v-for="(word, index) in words" :key="index" class="word" aria-hidden="true">
      <span v-for="(char, position) in word" :key="position" class="letter">{{
        char ?? '\u00a0'
      }}</span>
      <span class="count">{{ countLetters(word) }}</span>
    </span>
  </p>
</template>

<style scoped>
.mask {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.25rem 1.25rem;
}
.word {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.25rem;
}
.letter {
  min-width: 1rem;
  border-bottom: 2px solid var(--color-pinselblitz);
  font-size: 1.25rem;
  font-weight: 700;
  line-height: 1.3;
  text-align: center;
}
.count {
  margin-left: 0.25rem;
  color: var(--color-muted-foreground);
  font-size: 0.875rem;
  line-height: 1;
}
</style>
