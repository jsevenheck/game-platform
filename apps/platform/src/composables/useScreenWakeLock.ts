import { onBeforeUnmount, onMounted } from 'vue';

/**
 * Keeps the screen on while the component is shown. A phone that falls asleep
 * during someone else's turn would drop its connection. The browser releases
 * the lock whenever the page is hidden, so it is requested again on return.
 * Unsupported browsers, plain HTTP and battery saver simply keep the default.
 */
export function useScreenWakeLock(): void {
  let lock: WakeLockSentinel | null = null;
  let active = false;
  let requesting = false;

  async function acquire(): Promise<void> {
    if (!active || requesting || document.visibilityState !== 'visible') return;
    if (lock && !lock.released) return;
    if (!('wakeLock' in navigator)) return;
    requesting = true;
    try {
      const next = await navigator.wakeLock.request('screen');
      if (active) lock = next;
      else void next.release();
    } catch {
      // Refused (battery saver, no permission): the screen just dims as usual.
    } finally {
      requesting = false;
    }
  }

  const onVisibilityChange = () => void acquire();

  onMounted(() => {
    active = true;
    document.addEventListener('visibilitychange', onVisibilityChange);
    void acquire();
  });
  onBeforeUnmount(() => {
    active = false;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    void lock?.release().catch(() => {});
    lock = null;
  });
}
