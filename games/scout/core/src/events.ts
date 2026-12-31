import type { RoomView } from './types';

export interface AutoJoinRoomData {
  sessionId: string;
  name: string;
  playerId?: string;
  isHost?: boolean;
  resumeToken?: string;
  joinToken?: string;
}

export interface AutoJoinRoomResponse {
  ok: true;
  roomCode: string;
  playerId: string;
  resumeToken: string;
}

export interface ErrorResponse {
  ok: false;
  error: string;
}

export type BasicResponse = { ok: true } | ErrorResponse;

export interface ScoutActionPayload {
  roomCode: string;
  /** Must be the leftmost or rightmost card of the current prior set. */
  cardId: string;
  /** Insert before this row index; row.length appends to the end. */
  insertIndex: number;
  /** Whether to flip the scouted card before inserting it. */
  flip?: boolean;
  /** Optional official Scout & Show follow-up, consuming one token. */
  thenPlay?: {
    startIndex: number;
    count: number;
  };
}

export interface ClientToServerEvents {
  autoJoinRoom: (
    data: AutoJoinRoomData,
    cb: (res: AutoJoinRoomResponse | ErrorResponse) => void
  ) => void;

  startGame: (data: { roomCode: string }, cb: (res: BasicResponse) => void) => void;

  flipRow: (data: { roomCode: string; flip: boolean }, cb: (res: BasicResponse) => void) => void;

  playCards: (
    data: { roomCode: string; startIndex: number; count: number },
    cb: (res: BasicResponse) => void
  ) => void;

  pass: (data: ScoutActionPayload, cb: (res: BasicResponse) => void) => void;

  /** Host moves on without idle players; `turnKey` comes from the room view. */
  skipWaiting: (
    data: { roomCode: string; turnKey: string },
    cb: (res: BasicResponse) => void
  ) => void;

  playAgain: (data: { roomCode: string }, cb: (res: BasicResponse) => void) => void;

  requestState: (data: { roomCode: string }, cb?: (res: BasicResponse) => void) => void;
}

export interface ServerToClientEvents {
  roomUpdate: (data: RoomView) => void;
}
