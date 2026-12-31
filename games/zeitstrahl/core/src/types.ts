export type Phase = 'lobby' | 'placing' | 'reveal' | 'ended';

export interface TimelineEvent {
  id: string;
  /** Negative for years BC. */
  year: number;
  text: string;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Has confirmed a gap in the current round. */
  isDone: boolean;
}

export interface RoundResult {
  year: number;
  /** Gap n lies before event n of the timeline, the last gap after all events. */
  gap: number;
  /** Player id → chosen gap; players without a choice are missing. */
  picks: Record<string, number>;
  pointsGained: Record<string, number>;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
  /** How often the player found the right gap. */
  hits: number;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  answerSeconds: number;
  /** Sorted by year. During the reveal the new event is not part of it yet. */
  timeline: { year: number; text: string }[];
  /** The event to place, without its year. */
  eventText: string | null;
  players: PlayerView[];
  result: RoundResult | null;
  scores: ScoreEntry[];
  /** Time left when the view was built; null while no clock is running. */
  remainingMs: number | null;
  /** The part of the view that only its owner receives. */
  me: { gap: number | null };
}

/** A choice counts even without confirmation when the time runs out. */
export interface Pick {
  gap: number;
  confirmed: boolean;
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
  currentRound: number;
  totalRounds: number;
  answerSeconds: number;
  timeline: TimelineEvent[];
  /** The event to place; its year is secret until the reveal. */
  event: TimelineEvent | null;
  eventDeck: TimelineEvent[];
  /** Event ids this party has already played; shared by all of its matches. */
  seenEventIds: Set<string>;
  /** Content language of the match. */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  picks: Map<string, Pick>;
  scores: Map<string, number>;
  hits: Map<string, number>;
  roundResult: RoundResult | null;
  /** When the answer time ends; null while no clock is running. */
  deadline: number | null;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
