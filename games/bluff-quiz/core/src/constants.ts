export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 10;
export const DEFAULT_TOTAL_ROUNDS = 5;
export const MIN_TOTAL_ROUNDS = 1;
/** Upper bound the host may pick; the question library can lower it further. */
export const MAX_TOTAL_ROUNDS = 15;
export const MAX_BLUFF_LENGTH = 60;
/** Longest whole number accepted in the number mode, without separators. */
export const MAX_NUMBER_DIGITS = 12;

/** Picking the real answer among the bluffs. */
export const POINTS_TRUTH_VOTE = 2;
/** Per player who falls for a bluff, for each of its authors. */
export const POINTS_PER_FOOLED_PLAYER = 1;
/** Writing the real answer instead of a bluff. */
export const POINTS_KNEW_ANSWER = 3;

/** The host may only move on without the others once this many players are done. */
export const MIN_BLUFFS_TO_SKIP = 2;
export const MIN_VOTES_TO_SKIP = 1;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
