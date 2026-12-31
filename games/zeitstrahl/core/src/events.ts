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
  updateSettings: (
    data: { roomCode: string; totalRounds: number; answerSeconds: number },
    cb: Ack
  ) => void;
  startGame: (data: { roomCode: string }, cb: Ack) => void;
  /** Sent with every tap; `confirmed` tells the others not to wait any longer. */
  placeEvent: (
    data: { roomCode: string; round: number; gap: number; confirmed: boolean },
    cb: Ack
  ) => void;
  /** Host only. `phase` and `round` name the step the host saw when pressing the button. */
  skipWaiting: (data: { roomCode: string; phase: Phase; round: number }, cb: Ack) => void;
  nextRound: (data: { roomCode: string }, cb: Ack) => void;
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
  phaseChange: (data: { phase: Phase }) => void;
  error: (data: { message: string }) => void;
}
