export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 16;

/** How often everyone draws. */
export const DEFAULT_PASSES = 2;
export const MIN_PASSES = 1;
export const MAX_PASSES = 3;

export const DEFAULT_DRAW_SECONDS = 80;
export const MIN_DRAW_SECONDS = 40;
export const MAX_DRAW_SECONDS = 120;
export const DRAW_SECONDS_STEP = 20;

/** Time to pick a word; afterwards the game picks one. */
export const CHOOSE_SECONDS = 15;
export const REVEAL_SECONDS = 12;
/** Minimum time left when the clock restarts after everyone was gone. */
export const MIN_RESUME_MS = 15_000;

export const WORD_CHOICES = 3;
export const MAX_WORD_LENGTH = 30;
export const MAX_GUESS_LENGTH = 40;
/** The view carries only the latest guesses. */
export const MAX_VISIBLE_GUESSES = 30;

export const MAX_GUESS_POINTS = 100;
export const MIN_GUESS_POINTS = 40;

/** Share of the drawing time after which a letter is revealed. */
export const HINT_TIMES = [0.5, 0.75] as const;
/** A word gets at most one revealed letter per this many letters. */
export const LETTERS_PER_HINT = 3;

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

export const MAX_STROKES = 400;
export const MAX_BOARD_POINTS = 12_000;
/** Points in one message; longer pieces are split by the client. */
export const MAX_OP_POINTS = 200;

export const ROOM_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
