export type Phase = 'lobby' | 'choosing' | 'drawing' | 'reveal' | 'ended';
export type Locale = 'en' | 'de';

export interface Word {
  id: string;
  text: string;
  /** Other answers that count as correct. */
  aliases: string[];
}

export interface Stroke {
  color: number;
  brush: number;
  /** x and y in turn. */
  points: number[];
}

export interface Board {
  strokes: Stroke[];
  /** The strokes before the last "clear", so it can be undone. */
  cleared: Stroke[];
}

/** A stroke travels in pieces while it is being drawn: one `start`, then any number of `extend`. */
export type BoardOp =
  | { type: 'start'; color: number; brush: number; points: number[] }
  /** `stroke` is the index of the stroke, so a lost `start` never extends an older one. */
  | { type: 'extend'; stroke: number; points: number[] }
  | { type: 'undo' }
  | { type: 'clear' };

export type GuessResult = 'correct' | 'close' | 'wrong';

export interface Guess {
  id: number;
  playerId: string;
  text: string;
  result: GuessResult;
}

export interface GuessView {
  id: number;
  playerId: string;
  /** Missing for correct guesses, because the word stays secret. */
  text: string | null;
  result: GuessResult;
}

/** Why the drawing ended. */
export type EndReason = 'solved' | 'time' | 'left' | 'skipped';

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  points: number;
  /** Points of the current turn. */
  turnPoints: number;
  solved: boolean;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  passes: number;
  drawSeconds: number;
  currentTurn: number;
  totalTurns: number;
  players: PlayerView[];
  drawerId: string | null;
  /** Time left when the view was built; null while no clock is running. */
  remainingMs: number | null;
  /** One entry per character: a revealed character or null for a hidden letter. */
  mask: (string | null)[];
  guesses: GuessView[];
  endReason: EndReason | null;
  /** The part of the view that differs from player to player. */
  me: {
    /** Words to pick from; only for the drawer. */
    choices: string[];
    /** The word; missing for those who still have to guess it. */
    word: string | null;
  };
}

export interface ServerPlayer {
  id: string;
  name: string;
  socketId: string;
  isHost: boolean;
  connected: boolean;
  /** When the player dropped; the match waits a grace period before moving on. */
  disconnectedAt: number | null;
  resumeToken: string;
  points: number;
  turnPoints: number;
  solved: boolean;
}

export interface ServerRoom {
  roomCode: string;
  matchKey: string;
  hostPlayerId: string;
  phase: Phase;
  passes: number;
  drawSeconds: number;
  currentTurn: number;
  totalTurns: number;
  /** Player ids in drawing order; fixed when the game starts. */
  turnOrder: string[];
  drawerId: string | null;
  choices: Word[];
  word: Word | null;
  /** Character positions of the word in the order in which hints reveal them. */
  hintPositions: number[];
  /** When each of these letters appears. */
  hintTimes: number[];
  board: Board;
  deadline: number | null;
  guesses: Guess[];
  nextGuessId: number;
  endReason: EndReason | null;
  /** Word ids this party has already been offered; shared by all of its matches. */
  seenWordIds: Set<string>;
  /** Content language of the match. */
  locale: Locale;
  players: ServerPlayer[];
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
