<script setup lang="ts">
import { onBeforeUnmount, shallowRef, watch } from 'vue';
import SkipWaiting from './SkipWaiting.vue';

/**
 * Lets the host move on without an idle player. It appears only after a while,
 * so it neither rushes anyone nor sits under the finger that just ended a turn.
 */
const IDLE_MS = 15_000;

const props = defineProps<{
  /** Changes with every step of the game; the server rejects an outdated one. */
  turnKey: string;
  names: string[];
  help: string;
  pending?: boolean;
  testId?: string;
}>();
const emit = defineEmits<{ skip: [turnKey: string] }>();

const idle = shallowRef(false);
let timer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => props.turnKey,
  () => {
    idle.value = false;
    clearTimeout(timer);
    timer = setTimeout(() => (idle.value = true), IDLE_MS);
  },
  { immediate: true }
);
onBeforeUnmount(() => clearTimeout(timer));
</script>

<template>
  <SkipWaiting
    v-if="idle"
    :names="names"
    can-skip
    :help="help"
    :pending="pending"
    :test-id="testId"
    @skip="emit('skip', turnKey)"
  />
</template>
