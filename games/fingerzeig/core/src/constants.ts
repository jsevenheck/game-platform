export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
export const DEFAULT_TOTAL_ROUNDS = 8;
export const MIN_TOTAL_ROUNDS = 3;
/** Upper bound the host may pick; the prompt library can lower it further. */
export const MAX_TOTAL_ROUNDS = 20;

/** For pointing at (one of) the most chosen players. */
export const POINTS_MAJORITY = 1;
/** One vote per target is no majority: nobody scores then. */
export const MIN_VOTES_FOR_MAJORITY = 2;

/** The host may only move on without the others once this many players have voted. */
export const MIN_VOTES_TO_SKIP = 2;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
