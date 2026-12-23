export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 12;

/** Sheets per chain. A match never has more sheets than players. */
export const MIN_CHAIN_LENGTH = 3;
export const MAX_CHAIN_LENGTH = MAX_PLAYERS;
export const DEFAULT_CHAIN_LENGTH = 8;

export const TEXT_SECONDS = 60;
export const MIN_DRAW_SECONDS = 30;
export const MAX_DRAW_SECONDS = 180;
export const DRAW_SECONDS_STEP = 30;
export const DEFAULT_DRAW_SECONDS = 90;

/** Extra time the server waits for the entries clients hand in at zero. */
export const DEADLINE_GRACE_MS = 3_000;
/** Minimum time left when the clock restarts after everyone was gone. */
export const MIN_RESUME_MS = 15_000;

export const MAX_TEXT_LENGTH = 100;
export const IDEAS_PER_PLAYER = 5;

/** Coordinates are whole numbers from 0 to this value on both axes. */
export const MAX_COORDINATE = 999;
/** Index 0 is the paper itself and works as the eraser. */
export const COLORS = [
  '#fffdf7',
  '#1f2937',
  '#9ca3af',
  '#92400e',
  '#fcd9b6',
  '#dc2626',
  '#f97316',
  '#facc15',
  '#16a34a',
  '#38bdf8',
  '#1d4ed8',
  '#9333ea',
] as const;
export const ERASER = 0;
/** Brush diameters in coordinate units. */
export const BRUSHES = [5, 14, 40] as const;
/** Together these keep the largest drawing below the platform's 64 KB message limit. */
export const MAX_STROKES = 300;
export const MAX_STROKE_POINTS = 400;
export const MAX_DRAWING_POINTS = 5_000;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
