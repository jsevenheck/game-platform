export type Phase = 'lobby' | 'writing' | 'voting' | 'reveal' | 'ended';

/** `numbers` asks for a number and lists the answers by size. */
export type GameMode = 'words' | 'numbers';

export interface Question {
  id: string;
  text: string;
  answer: string;
  /** Other spellings that count as the real answer. */
  aliases: string[];
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Has nothing left to do in the current writing or voting phase. */
  isDone: boolean;
}

export interface OptionView {
  id: string;
  text: string;
}

export interface RevealedOption extends OptionView {
  isTruth: boolean;
  /** Players who wrote this bluff; several when they had the same idea. */
  authorIds: string[];
  voterIds: string[];
}

export interface RoundResult {
  options: RevealedOption[];
  /** Players who wrote the real answer and therefore did not vote. */
  knewAnswerIds: string[];
  pointsGained: Record<string, number>;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
}

/** The part of the view that only its owner receives. */
export interface PrivateView {
  bluff: string | null;
  knewAnswer: boolean;
  ownOptionId: string | null;
  votedOptionId: string | null;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  mode: GameMode;
  question: string | null;
  players: PlayerView[];
  options: OptionView[];
  result: RoundResult | null;
  scores: ScoreEntry[];
  me: PrivateView;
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

export interface ServerOption {
  id: string;
  text: string;
  isTruth: boolean;
  authorIds: string[];
}

export interface ServerRoom {
  roomCode: string;
  matchKey: string;
  hostPlayerId: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  mode: GameMode;
  question: Question | null;
  questionDeck: Question[];
  /** Question ids this party has already played; shared by all of its matches. */
  seenQuestionIds: Set<string>;
  /** Content language of the match (questions and answers). */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  bluffs: Map<string, string>;
  knewAnswerIds: Set<string>;
  options: ServerOption[];
  votes: Map<string, string>;
  scores: Map<string, number>;
  roundResult: RoundResult | null;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
