export type Phase = 'lobby' | 'answering' | 'allSubmitted' | 'reveal' | 'ended';

export interface Prompt {
  id: string;
  text: string;
}

export interface PlayerView {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  hasSubmitted: boolean;
}

export interface AnswerEntry {
  playerId: string;
  answer: string;
}

export interface AnswerGroup {
  answer: string;
  playerIds: string[];
  playerNames: string[];
  count: number;
}

export interface WinnerEntry {
  playerId: string;
  name: string;
}

export interface ScoreEntry {
  playerId: string;
  name: string;
  cows: number;
  hasPinkCow: boolean;
}

export interface RoundResult {
  groups: AnswerGroup[];
  /** The answer with a unique highest count, or null on a majority tie. */
  majorityAnswer: string | null;
  unmatchedPlayerIds: string[];
  pinkCowPlayerId: string | null;
  winnerIds: string[];
}

export interface RoomView {
  roomCode: string;
  phase: Phase;
  currentRound: number;
  totalRounds: number;
  targetCows: number;
  prompt: { id: string; text: string } | null;
  players: PlayerView[];
  answers: AnswerEntry[];
  result: RoundResult | null;
  winners: WinnerEntry[];
  scores: ScoreEntry[];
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
  /** Target the host picked in the lobby; `targetCows` starts from it on every (re)start. */
  baseTargetCows: number;
  /** Current target after official same-round tie-break escalation. */
  targetCows: number;
  prompt: Prompt | null;
  promptDeck: Prompt[];
  /** Content language of the match (prompt texts). */
  locale: 'en' | 'de';
  /** Prompt ids this party has already played, so replays do not repeat them. */
  seenPromptIds: Set<string>;
  /** The host moved on without the missing players: a late return must not reopen the phase. */
  waitingSkipped: boolean;
  players: ServerPlayer[];
  answers: Map<string, string>;
  cows: Map<string, number>;
  pinkCowPlayerId: string | null;
  roundResult: RoundResult | null;
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
  sessionId?: string;
}
