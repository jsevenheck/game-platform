export type Phase = 'lobby' | 'guessing' | 'allSubmitted' | 'reveal' | 'ended';

export interface Question {
  id: string;
  text: string;
  answer: number;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  hasSubmitted: boolean;
}

export interface GuessEntry {
  playerId: string;
  guess: number;
}

/** `closest`: 1 point for the closest guess. `podium`: 3 / 2 / 1 for the three closest. */
export type Scoring = 'closest' | 'podium';

export interface WinnerEntry {
  playerId: string;
  name: string;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
}

export interface DisplayRange {
  lo: number;
  hi: number;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  question: { id: string; text: string } | null;
  players: PlayerView[];
  guesses: GuessEntry[];
  solution: number | null;
  winners: WinnerEntry[];
  scoring: Scoring;
  /** Points each player earned this round; empty until the solution is out. */
  roundPoints: Record<string, number>;
  scores: ScoreEntry[];
  displayRange: DisplayRange | null;
}

export interface ServerPlayer {
  id: string;
  name: string;
  socketId: string;
  isHost: boolean;
  connected: boolean;
  resumeToken: string;
}

export interface ServerRoom {
  roomCode: string;
  matchKey: string;
  hostPlayerId: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  /** How a round is scored; the host chooses it in the lobby. */
  scoring: Scoring;
  question: Question | null;
  questionDeck: Question[];
  /** Content language of the match (question texts). */
  locale: 'en' | 'de';
  /** Question ids this party has already played, so replays do not repeat them. */
  seenQuestionIds: Set<string>;
  /** The host moved on without the missing players: a late return must not reopen the phase. */
  waitingSkipped: boolean;
  players: ServerPlayer[];
  guesses: Map<string, number>;
  scores: Map<string, number>;
  displayRange: DisplayRange | null;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  /** Match key this game resume token belongs to. Older sessions may omit it. */
  sessionId?: string;
}
