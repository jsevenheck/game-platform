export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
/** With two players both would always score the same, so there is no contest. */
export const MIN_PLAYERS_VERSUS = 3;

/** In one pass everyone gives one hint. */
export const DEFAULT_PASSES = 1;
export const MIN_PASSES = 1;
export const MAX_PASSES = 3;

export const MAX_CLUE_LENGTH = 40;

export const SCALE_MIN = 0;
export const SCALE_MAX = 100;
/** The target keeps this distance from both ends, so an extreme hint is never perfect. */
export const TARGET_MARGIN = 5;

/** Points by distance to the target, closest first. */
export const SCORE_BANDS = [
  { maxDistance: 4, points: 4 },
  { maxDistance: 9, points: 3 },
  { maxDistance: 15, points: 2 },
  { maxDistance: 22, points: 1 },
] as const;
export const MAX_TURN_POINTS = SCORE_BANDS[0].points;

/** The host may only end the guessing early once this many guesses are in. */
export const MIN_GUESSES_TO_SKIP = 1;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
