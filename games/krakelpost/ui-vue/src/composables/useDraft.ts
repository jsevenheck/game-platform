import { ref, watch, type Ref } from 'vue';

const DRAFT_KEY = 'krakelpost.draft';

/**
 * An unfinished sheet that survives a reload or a short connection loss (the
 * game view is rebuilt after both). Only the newest draft is kept.
 */
export function useDraft<T>(id: string, initial: T): Ref<T> {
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
  const draft = ref(start) as Ref<T>;
  watch(draft, (value) => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ id, value }));
    } catch {
      // See above.
    }
  });
  return draft;
}
