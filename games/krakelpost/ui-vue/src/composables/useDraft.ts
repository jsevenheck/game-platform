import { shallowRef, watch, type ShallowRef } from 'vue';

const DRAFT_KEY = 'krakelpost.draft';

/**
 * An unfinished sheet that survives a reload or a short connection loss (the
 * game view is rebuilt after both). Only the newest draft is kept.
 * Replace the value instead of changing it; it is not deeply reactive.
 */
export function useDraft<T>(id: string, initial: T): ShallowRef<T> {
  let start = initial;
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as {
      id: string;
      value: T;
    } | null;
    if (saved?.id === id) start = saved.value;
  } catch {
    // Storage can be blocked; drafts then only live as long as the view.
  }
  const draft = shallowRef(start);
  watch(draft, (value) => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ id, value }));
    } catch {
      // See above.
    }
  });
  return draft;
}
