export type Phase = 'lobby' | 'ranking' | 'reveal' | 'ended';

export interface Topic {
  id: string;
  title: string;
  items: string[];
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Has handed in a list for the current round. */
  isDone: boolean;
}

export interface ItemResult {
  /** Middle placement of the group; ends in .5 when it falls between two tiers. */
  median: number;
  /** How far the players are from the middle on average; 0 means full agreement. */
  dispute: number;
}

export interface RoundResult {
  /** One entry per item of the topic, in the same order. */
  items: ItemResult[];
  /** Player id → tier index per item. */
  lists: Record<string, number[]>;
  pointsGained: Record<string, number>;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
}

/** The two players whose lists were most alike over the whole match. */
export interface ClosestPair {
  playerIds: [string, string];
  /** 100 means identical lists. */
  percent: number;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  topic: { title: string; items: string[] } | null;
  players: PlayerView[];
  result: RoundResult | null;
  scores: ScoreEntry[];
  /** Only at the end of the match. */
  closestPair: ClosestPair | null;
  /** The part of the view that only its owner receives. */
  me: { list: number[] | null };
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
  topic: Topic | null;
  topicDeck: Topic[];
  /** Topic ids this party has already played; shared by all of its matches. */
  seenTopicIds: Set<string>;
  /** Content language of the match. */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  /** Player id → tier index per item, for the current round. */
  lists: Map<string, number[]>;
  /** The lists of all finished rounds. */
  history: Map<string, number[]>[];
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
