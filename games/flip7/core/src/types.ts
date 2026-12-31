import type { Card, ActionCard } from './deck';

export type Phase = 'lobby' | 'playing' | 'roundEnd' | 'ended';

export interface Player {
  id: string;
  name: string;
  resumeToken: string;
  totalScore: number;
  connected: boolean;
  /** When the player last dropped (see `isPlayerAbsent`). */
  disconnectedAt?: number | null;
  isHost: boolean;
  socketId: string | null;
}

export type RoundPlayerStatus = 'active' | 'stayed' | 'busted';

export interface DeferredAction {
  action: ActionCard['action'];
  card: Card;
}

export interface RoundPlayer {
  playerId: string;
  status: RoundPlayerStatus;
  numberCards: number[];
  modifierAdds: number[];
  hasX2: boolean;
  hasSecondChance: boolean;
  flipThreeRemaining: number;
  /** Action cards drawn during Flip Three, resolved after all 3 draws complete. */
  deferredActions: DeferredAction[];
  /** The last card drawn by this player (set for every draw, including bust/secondChance triggers). */
  lastDrawnCard: Card | null;
}

export interface PendingAction {
  drawerId: string;
  action: 'freeze' | 'flipThree' | 'secondChance';
  eligibleTargets: string[];
}

export type RoundPhase = 'initialDeal' | 'playing';

export interface RoundState {
  roundNumber: number;
  phase: RoundPhase;
  dealerIndex: number;
  turnOrder: string[];
  currentTurnIndex: number;
  /** Whose turn it was before a Flip Three moved play to its target; play goes on from there. */
  resumeTurnIndex: number | null;
  deck: Card[];
  discard: Card[];
  players: Record<string, RoundPlayer>;
  pendingAction: PendingAction | null;
  roundEndReason: 'allDone' | 'flip7' | null;
  flip7PlayerId: string | null;
}

export interface Room {
  code: string;
  ownerId: string | null;
  hostId: string | null;
  phase: Phase;
  players: Record<string, Player>;
  targetScore: number;
  currentRound: RoundState | null;
  roundHistory: RoundHistoryEntry[];
  winnerIds: string[];
}

export interface RoundHistoryEntry {
  roundNumber: number;
  scores: Record<string, number>;
  flip7PlayerId: string | null;
}

// ─── Client-safe view types (strip secrets + raw deck order) ─────────────────

export interface PlayerView {
  id: string;
  name: string;
  totalScore: number;
  connected: boolean;
  isHost: boolean;
}

export interface RoundPlayerView {
  playerId: string;
  status: RoundPlayerStatus;
  numberCards: number[];
  modifierAdds: number[];
  hasX2: boolean;
  hasSecondChance: boolean;
  flipThreeRemaining: number;
  /** The last card drawn by this player – used by the client to reveal the card before applying dramatic state changes (bust / secondChance). */
  lastDrawnCard: Card | null;
}

export interface PendingActionView {
  drawerId: string;
  action: 'freeze' | 'flipThree' | 'secondChance';
  eligibleTargets: string[];
}

export interface RoundView {
  roundNumber: number;
  phase: RoundPhase;
  currentTurnPlayerId: string | null;
  /** Names the current step; send it with `skipWaiting`. */
  turnKey: string;
  deckSize: number;
  discardSize: number;
  players: RoundPlayerView[];
  pendingAction: PendingActionView | null;
  roundEndReason: 'allDone' | 'flip7' | null;
  flip7PlayerId: string | null;
}

export interface RoomView {
  code: string;
  ownerId: string | null;
  phase: Phase;
  players: PlayerView[];
  targetScore: number;
  currentRound: RoundView | null;
  roundHistory: RoundHistoryEntry[];
  winnerIds: string[];
}

export interface StoredSession {
  playerId: string;
  roomCode: string;
  name: string;
  resumeToken: string;
}
