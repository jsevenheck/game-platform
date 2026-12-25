export type Phase = 'lobby' | 'ready' | 'explaining' | 'turnEnd' | 'ended';
export type TeamId = 'a' | 'b';
/** `open`: the time ran out while the card was in play. */
export type Outcome = 'correct' | 'skipped' | 'buzzed' | 'open';

export interface Card {
  id: string;
  word: string;
  forbidden: string[];
}

export interface PlayedCard {
  id: string;
  word: string;
  outcome: Outcome;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  team: TeamId;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  rounds: number;
  turnSeconds: number;
  currentTurn: number;
  totalTurns: number;
  players: PlayerView[];
  /** The team that explains and guesses in this turn. */
  activeTeam: TeamId | null;
  explainerId: string | null;
  /** Time left in this turn when the view was built; null while no clock is running. */
  remainingMs: number | null;
  scores: Record<TeamId, number>;
  /** Finished cards of the current turn, oldest first. */
  turnCards: PlayedCard[];
  /** The part of the view that differs from player to player. */
  me: {
    /** The card in play; missing for those who have to guess it. */
    card: Card | null;
  };
}

export interface ServerPlayer {
  id: string;
  name: string;
  socketId: string;
  isHost: boolean;
  team: TeamId;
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
  rounds: number;
  turnSeconds: number;
  currentTurn: number;
  totalTurns: number;
  /** Explainers of each team in playing order; fixed when the game starts. */
  turnOrder: Record<TeamId, string[]>;
  explainerId: string | null;
  card: Card | null;
  deadline: number | null;
  turnCards: PlayedCard[];
  /** Card ids this party has already played; shared by all of its matches. */
  seenCardIds: Set<string>;
  /** Content language of the match. */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  scores: Record<TeamId, number>;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
