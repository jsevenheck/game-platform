export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 5;
/** Scout tokens each player may spend per round in a 2-player game. */
export const TWO_PLAYER_SCOUT_TOKENS = 3;
export const DECK_SIZE = 45;
export const CARD_VALUES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

// Room cleanup timers (mirrors existing games)
export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
export const ROOM_ENDED_CLEANUP_MS = 60 * 60 * 1000;
