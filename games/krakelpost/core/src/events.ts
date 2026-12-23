import type { Phase, RoomView, SheetView, Stroke } from './types';

export type ActionResult = { ok: true } | { ok: false; error: string };
export type ChainResult = { ok: true; sheets: SheetView[] } | { ok: false; error: string };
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
    data: { roomCode: string; chainLength: number; drawSeconds: number },
    cb: Ack
  ) => void;
  startGame: (data: { roomCode: string }, cb: Ack) => void;
  /** `step` names the step the entry was made for, so a late one never hits the next step. */
  submitText: (data: { roomCode: string; step: number; text: string }, cb: Ack) => void;
  submitDrawing: (data: { roomCode: string; step: number; strokes: Stroke[] }, cb: Ack) => void;
  /** Host only. `chainIndex` and `shown` name what the host saw when pressing the button. */
  revealNext: (data: { roomCode: string; chainIndex: number; shown: number }, cb: Ack) => void;
  /** After the match: fetches one finished chain. */
  getChain: (
    data: { roomCode: string; chainIndex: number },
    cb: (res: ChainResult) => void
  ) => void;
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
  phaseChange: (data: { phase: Phase }) => void;
  error: (data: { message: string }) => void;
}
