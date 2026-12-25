import type { Outcome, Phase, RoomView, TeamId } from './types';

export type ActionResult = { ok: true } | { ok: false; error: string };
type Ack = (res: ActionResult) => void;

export interface ClientToServerEvents {
  autoJoinRoom: (
    data: { sessionId: string; playerId?: string; joinToken?: string; resumeToken?: string },
    cb: (
      res:
        | { ok: true; roomCode: string; playerId: string; resumeToken: string }
        | { ok: false; error: string }
    ) => void
  ) => void;
  syncAuthority: (data: { roomCode: string }, cb: Ack) => void;
  updateSettings: (
    data: { roomCode: string; rounds: number; turnSeconds: number },
    cb: Ack
  ) => void;
  switchTeam: (data: { roomCode: string; team: TeamId }, cb: Ack) => void;
  shuffleTeams: (data: { roomCode: string }, cb: Ack) => void;
  startGame: (data: { roomCode: string }, cb: Ack) => void;
  startTurn: (data: { roomCode: string; turn: number }, cb: Ack) => void;
  /** `cardId` is the card the player saw, so a late tap never hits the next card. */
  markCard: (
    data: { roomCode: string; cardId: string; outcome: Exclude<Outcome, 'open'> },
    cb: Ack
  ) => void;
  /** Host only, after the turn: settles disputes. */
  correctCard: (
    data: { roomCode: string; cardId: string; outcome: Exclude<Outcome, 'open'> },
    cb: Ack
  ) => void;
  /** Host only: a teammate explains instead. */
  skipExplainer: (data: { roomCode: string; turn: number; explainerId: string }, cb: Ack) => void;
  nextTurn: (data: { roomCode: string }, cb: Ack) => void;
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
  phaseChange: (data: { phase: Phase }) => void;
  error: (data: { message: string }) => void;
}
