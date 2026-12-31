import type { Board, BoardOp, GuessResult, Phase, RoomView } from './types';

export type ActionResult = { ok: true } | { ok: false; error: string };
export type GuessAck = { ok: true; result: GuessResult } | { ok: false; error: string };
export type BoardAck = { ok: true; turn: number; board: Board } | { ok: false; error: string };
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
    data: { roomCode: string; passes: number; drawSeconds: number },
    cb: Ack
  ) => void;
  startGame: (data: { roomCode: string }, cb: Ack) => void;
  /** `turn` is the turn the player saw, so a late message never hits the next one. */
  chooseWord: (data: { roomCode: string; turn: number; choice: number }, cb: Ack) => void;
  draw: (data: { roomCode: string; turn: number; op: BoardOp }, cb: Ack) => void;
  /** The whole drawing, for everyone who just joined or lost track. */
  getBoard: (data: { roomCode: string }, cb: (res: BoardAck) => void) => void;
  submitGuess: (
    data: { roomCode: string; turn: number; text: string },
    cb: (res: GuessAck) => void
  ) => void;
  /** Host only: ends the turn of a drawer who does not draw. */
  skipTurn: (data: { roomCode: string; turn: number }, cb: Ack) => void;
  /** Host only: moves on before the reveal time is up. */
  nextTurn: (data: { roomCode: string; turn: number }, cb: Ack) => void;
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
  phaseChange: (data: { phase: Phase }) => void;
  /** Sent to everyone but the drawer, whose own board is already up to date. */
  boardOp: (data: { turn: number; op: BoardOp }) => void;
  error: (data: { message: string }) => void;
}
