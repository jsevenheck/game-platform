export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const DEFAULT_TOTAL_ROUNDS = 8;
export const MIN_TOTAL_ROUNDS = 4;
export const MAX_TOTAL_ROUNDS = 12;

/** Time to pick a gap, in seconds; 0 plays without a clock. */
export const ANSWER_SECONDS_OPTIONS = [0, 30, 60] as const;
export const DEFAULT_ANSWER_SECONDS = 60;
/** Minimum time left when the clock restarts after everyone was gone. */
export const MIN_RESUME_MS = 15_000;

/** Events already on the timeline when the match starts. */
export const START_EVENTS = 3;
/**
 * No two events of a match are closer than this. Sources often differ by one
 * year (premiere or release, decision or opening), which must not cost points.
 */
export const MIN_YEARS_APART = 2;

export const POINTS_EXACT = 2;
export const POINTS_NEAR = 1;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
