import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef } from 'vue';

/** Seconds until `deadlineAt()`; calls `onZero` once when the time is up. */
export function useCountdown(
  deadlineAt: () => number | null,
  onZero?: () => void
): ComputedRef<number | null> {
  const now = ref(Date.now());
  let fired = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  function tick() {
    now.value = Date.now();
    const deadline = deadlineAt();
    if (fired || deadline === null || now.value < deadline) return;
    fired = true;
    onZero?.();
  }
  onMounted(() => {
    timer = setInterval(tick, 250);
  });
  onBeforeUnmount(() => clearInterval(timer));

  return computed(() => {
    const deadline = deadlineAt();
    return deadline === null ? null : Math.max(0, Math.ceil((deadline - now.value) / 1000));
  });
}
