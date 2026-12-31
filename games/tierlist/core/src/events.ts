import type { Phase, RoomView } from './types';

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
  updateSettings: (data: { roomCode: string; totalRounds: number }, cb: Ack) => void;
  startGame: (data: { roomCode: string }, cb: Ack) => void;
  /** One tier index per item. May be repeated until the round is revealed. */
  submitList: (data: { roomCode: string; round: number; list: number[] }, cb: Ack) => void;
  /** Host only. `phase` and `round` name the step the host saw when pressing the button. */
  skipWaiting: (data: { roomCode: string; phase: Phase; round: number }, cb: Ack) => void;
  nextRound: (data: { roomCode: string }, cb: Ack) => void;
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
  phaseChange: (data: { phase: Phase }) => void;
  error: (data: { message: string }) => void;
}
