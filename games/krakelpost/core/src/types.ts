export type Phase = 'lobby' | 'playing' | 'reveal' | 'ended';

export interface Stroke {
  /** Index into `COLORS`. */
  color: number;
  /** Index into `BRUSHES`. */
  brush: number;
  /** Flat list: x0, y0, x1, y1, … A single point is a dot. */
  points: number[];
}

export type SheetContent = { kind: 'text'; text: string } | { kind: 'drawing'; strokes: Stroke[] };

/** What a player does with a chain in the current step. */
export type Task =
  | { kind: 'write'; ideas: string[] }
  | { kind: 'draw'; text: string }
  | { kind: 'describe'; strokes: Stroke[] };

export interface Settings {
  chainLength: number;
  drawSeconds: number;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Has nothing (left) to do in the current step. */
  isDone: boolean;
}

export type SheetView = SheetContent & {
  /** Null when the game supplied the sentence because its player was absent. */
  authorName: string | null;
};

export interface RevealView {
  chainIndex: number;
  /** Only the sheets that have been turned over so far. */
  sheets: SheetView[];
  totalSheets: number;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  settings: Settings;
  players: PlayerView[];
  step: number;
  totalSteps: number;
  /** Relative, because the clocks of server and clients can differ. */
  remainingMs: number | null;
  /** The viewer's own task; null when there is nothing to do. */
  task: Task | null;
  /** Came back after the match had started without them. */
  isSpectator: boolean;
  /** Names of the players who started the chains; empty before the reveal. */
  chainOwners: string[];
  reveal: RevealView | null;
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
}

export type Sheet = SheetContent & { playerId: string | null };

export interface ServerRoom {
  roomCode: string;
  matchKey: string;
  hostPlayerId: string;
  phase: Phase;
  settings: Settings;
  /** Content language of the match (suggested sentences). */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  /** Participants in passing order; chain `i` was started by `order[i]`. */
  order: string[];
  chains: Sheet[][];
  ideas: Map<string, string[]>;
  /** Ideas this party was already offered; shared across replays. */
  seenIdeas: Set<string>;
  /** Zero-based. */
  step: number;
  totalSteps: number;
  submissions: Map<string, SheetContent>;
  /** Null outside of `playing` and while the clock is paused. */
  deadline: number | null;
  /** Time that was left when the last participant dropped. */
  pausedMs: number;
  revealChain: number;
  revealedSheets: number;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
