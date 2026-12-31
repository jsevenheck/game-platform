export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 12;
export const DEFAULT_TOTAL_ROUNDS = 4;
export const MIN_TOTAL_ROUNDS = 2;
export const MAX_TOTAL_ROUNDS = 10;

/** Best first; everywhere else a tier is its index in this list. */
export const TIERS = ['S', 'A', 'B', 'C', 'D'] as const;
export const ITEMS_PER_TOPIC = 8;

export const POINTS_EXACT = 2;
export const POINTS_NEAR = 1;

/** A group opinion needs at least two lists. */
export const MIN_LISTS_TO_SKIP = 2;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
