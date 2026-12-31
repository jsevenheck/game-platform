import { ref, watch, type Ref } from 'vue';
import { ITEMS_PER_TOPIC } from '@shared/constants';
import { readTierList } from '@shared/rules';

const DRAFT_KEY = 'tierlist.draft';

/** The tier of every item, or null while an item is not placed yet. */
export type Draft = (number | null)[];

function loadDraft(key: string): Draft | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as {
      key?: string;
      draft?: Draft;
    } | null;
    if (saved?.key !== key || !Array.isArray(saved.draft)) return null;
    // Checked as a full list, with a valid stand-in for the open places.
    return readTierList(saved.draft.map((tier) => tier ?? 0)) && [...saved.draft];
  } catch {
    return null;
  }
}

/** The own unfinished list. It survives a reload, but not a new round (`key`). */
export function useDraft(key: string, submitted: number[] | null): Ref<Draft> {
  const draft = ref<Draft>(
    loadDraft(key) ??
      (submitted ? [...submitted] : Array.from({ length: ITEMS_PER_TOPIC }, () => null))
  );
  watch(
    draft,
    (value) => {
      try {
        sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ key, draft: value }));
      } catch {
        // Storage can be blocked; the draft then lives in memory only.
      }
    },
    { deep: true }
  );
  return draft;
}
