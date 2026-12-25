export type Phase = 'lobby' | 'clue' | 'guessing' | 'reveal' | 'ended';
/** `coop`: everyone collects points for one shared total. `versus`: everyone for themselves. */
export type Mode = 'coop' | 'versus';

export interface Scale {
  id: string;
  left: string;
  right: string;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Has guessed in the current turn. */
  isDone: boolean;
}

export interface GuessResult {
  playerId: string;
  value: number;
  points: number;
}

export interface TurnResult {
  target: number;
  /** Closest guess first. */
  guesses: GuessResult[];
  /** Rounded average of all guesses; also what the clue giver gets in versus mode. */
  averagePoints: number;
  pointsGained: Record<string, number>;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
}

export interface TeamScore {
  points: number;
  /** What was possible in the turns that were actually played. */
  max: number;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  mode: Mode;
  passes: number;
  /** A round is one hint by one player. */
  currentRound: number;
  totalRounds: number;
  players: PlayerView[];
  clueGiverId: string | null;
  scale: { left: string; right: string } | null;
  clue: string | null;
  result: TurnResult | null;
  scores: ScoreEntry[];
  team: TeamScore;
  /** The part of the view that only its owner receives. */
  me: {
    /** Only for the clue giver. */
    target: number | null;
    canSwapScale: boolean;
    guess: number | null;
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
}

export interface ServerRoom {
  roomCode: string;
  matchKey: string;
  hostPlayerId: string;
  phase: Phase;
  mode: Mode;
  passes: number;
  currentRound: number;
  totalRounds: number;
  /** Clue givers in playing order; fixed when the game starts. */
  turnOrder: string[];
  scale: Scale | null;
  scaleSwapped: boolean;
  target: number;
  clue: string | null;
  /** Scale ids this party has already played; shared by all of its matches. */
  seenScaleIds: Set<string>;
  /** Content language of the match. */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  guesses: Map<string, number>;
  scores: Map<string, number>;
  team: TeamScore;
  turnResult: TurnResult | null;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
