export type Phase = 'lobby' | 'voting' | 'reveal' | 'ended';

export interface Prompt {
  id: string;
  text: string;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  /** Has pointed at someone in the current voting phase. */
  isDone: boolean;
}

export interface TallyEntry {
  playerId: string;
  voterIds: string[];
}

export interface RoundResult {
  /** Only players with at least one vote, most votes first. */
  tally: TallyEntry[];
  /** The most chosen players; empty when nobody got at least two votes. */
  majorityIds: string[];
  pointsGained: Record<string, number>;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  points: number;
  /** How many votes this player collected in all finished rounds. */
  votesReceived: number;
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  prompt: string | null;
  players: PlayerView[];
  result: RoundResult | null;
  scores: ScoreEntry[];
  /** The part of the view that only its owner receives. */
  me: { targetId: string | null };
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
  prompt: Prompt | null;
  promptDeck: Prompt[];
  /** Prompt ids this party has already played; shared by all of its matches. */
  seenPromptIds: Set<string>;
  /** Content language of the match. */
  locale: 'en' | 'de';
  players: ServerPlayer[];
  /** Voter id → target id. */
  votes: Map<string, string>;
  scores: Map<string, number>;
  votesReceived: Map<string, number>;
  roundResult: RoundResult | null;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
