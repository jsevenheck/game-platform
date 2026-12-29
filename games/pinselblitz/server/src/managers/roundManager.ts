import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import { applyBoardOp, emptyBoard, readBoardOp } from '../../../core/src/board';
import {
  CHOOSE_SECONDS,
  HINT_TIMES,
  MAX_DRAW_SECONDS,
  MAX_PASSES,
  MAX_PLAYERS,
  MIN_DRAW_SECONDS,
  MIN_PASSES,
  MIN_PLAYERS,
  MIN_RESUME_MS,
  REVEAL_SECONDS,
} from '../../../core/src/constants';
import {
  judgeGuess,
  pickHintPositions,
  pointsForDrawer,
  pointsForGuess,
  readGuess,
} from '../../../core/src/rules';
import type {
  BoardOp,
  EndReason,
  GuessResult,
  ServerPlayer,
  ServerRoom,
  Word,
} from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { drawChoices } from '../utils/wordLibrary';

export class PinselblitzError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PinselblitzError';
  }
}

const movedOn = () => new PinselblitzError('The game has already moved on');

/** Only possible before the game starts. */
export function updateSettings(room: ServerRoom, passes: number, drawSeconds: number): void {
  if (room.phase !== 'lobby')
    throw new PinselblitzError(`Cannot change settings in phase ${room.phase}`);
  if (!Number.isInteger(passes) || passes < MIN_PASSES || passes > MAX_PASSES)
    throw new PinselblitzError(
      `Drawings per player must be a whole number between ${MIN_PASSES} and ${MAX_PASSES}`
    );
  if (
    !Number.isInteger(drawSeconds) ||
    drawSeconds < MIN_DRAW_SECONDS ||
    drawSeconds > MAX_DRAW_SECONDS
  )
    throw new PinselblitzError(
      `Drawing time must be between ${MIN_DRAW_SECONDS} and ${MAX_DRAW_SECONDS} seconds`
    );
  room.passes = passes;
  room.drawSeconds = drawSeconds;
}

export function startGame(room: ServerRoom, now: number = Date.now()): void {
  if (room.phase !== 'lobby')
    throw new PinselblitzError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new PinselblitzError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.players.length > MAX_PLAYERS)
    throw new PinselblitzError(`Too many players (max ${MAX_PLAYERS})`);
  room.turnOrder = room.players.map((player) => player.id);
  room.totalTurns = room.passes * room.turnOrder.length;
  prepareTurn(room, 1, now);
}

function prepareTurn(room: ServerRoom, turn: number, now: number): void {
  room.currentTurn = turn;
  room.drawerId = room.turnOrder[(turn - 1) % room.turnOrder.length]!;
  room.choices = drawChoices(room.locale, room.seenWordIds);
  room.word = null;
  room.hintPositions = [];
  room.board = emptyBoard();
  room.guesses = [];
  room.endReason = null;
  for (const player of room.players) {
    player.solved = false;
    player.turnPoints = 0;
  }
  room.deadline = now + CHOOSE_SECONDS * 1000;
  room.phase = 'choosing';
}

/** The next turn gets ready, or the game is over. */
function advance(room: ServerRoom, now: number): void {
  if (room.currentTurn < room.totalTurns) {
    prepareTurn(room, room.currentTurn + 1, now);
    return;
  }
  room.phase = 'ended';
  room.drawerId = null;
  room.deadline = null;
}

function beginDrawing(room: ServerRoom, word: Word, now: number): void {
  room.word = word;
  room.choices = [];
  room.hintPositions = pickHintPositions(word.text);
  room.deadline = now + room.drawSeconds * 1000;
  room.phase = 'drawing';
}

function finishDrawing(room: ServerRoom, reason: EndReason, now: number): void {
  const drawer = findPlayer(room, room.drawerId!);
  // Someone who was gone the whole time should not cost the drawer points.
  const guessers = room.players.filter(
    (player) => player.id !== room.drawerId && (player.solved || !isAbsent(player, now))
  );
  if (drawer) {
    drawer.turnPoints = pointsForDrawer(guessers.map((player) => player.turnPoints));
    drawer.points += drawer.turnPoints;
  }
  room.endReason = reason;
  room.deadline = now + REVEAL_SECONDS * 1000;
  room.phase = 'reveal';
}

function requireDrawer(room: ServerRoom, playerId: string): void {
  if (room.drawerId !== playerId) throw new PinselblitzError('It is not your turn');
}

export function chooseWord(
  room: ServerRoom,
  playerId: string,
  turn: number,
  choice: number,
  now: number = Date.now()
): void {
  if (room.phase !== 'choosing' || room.currentTurn !== turn) throw movedOn();
  requireDrawer(room, playerId);
  const word = room.choices[choice];
  if (!word) throw new PinselblitzError('Unknown word');
  beginDrawing(room, word, now);
}

/** Adds one step to the drawing and returns the checked version for the others. */
export function draw(room: ServerRoom, playerId: string, turn: number, input: unknown): BoardOp {
  if (room.phase !== 'drawing' || room.currentTurn !== turn) throw movedOn();
  requireDrawer(room, playerId);
  const op = readBoardOp(input);
  if (!op) throw new PinselblitzError('This is not a valid drawing step');
  if (!applyBoardOp(room.board, op))
    throw new PinselblitzError('This drawing step is not possible');
  return op;
}

export function submitGuess(
  room: ServerRoom,
  playerId: string,
  turn: number,
  rawText: string,
  now: number = Date.now()
): GuessResult {
  if (room.phase !== 'drawing' || room.currentTurn !== turn || now >= room.deadline!)
    throw movedOn();
  const player = findPlayer(room, playerId);
  if (!player || playerId === room.drawerId)
    throw new PinselblitzError('You cannot guess your own drawing');
  if (player.solved) throw new PinselblitzError('You have already guessed the word');
  const text = readGuess(rawText);
  if (!text) throw new PinselblitzError('Please enter a guess');
  const result = judgeGuess(room.word!, text);
  room.guesses.push({ id: room.nextGuessId++, playerId, text, result });
  if (result === 'correct') {
    player.solved = true;
    player.turnPoints = pointsForGuess(room.deadline! - now, room.drawSeconds * 1000);
    player.points += player.turnPoints;
  }
  return result;
}

export function skipTurn(room: ServerRoom, turn: number, now: number = Date.now()): void {
  if (room.currentTurn !== turn) throw movedOn();
  if (room.phase === 'choosing') advance(room, now);
  else if (room.phase === 'drawing') finishDrawing(room, 'skipped', now);
  else throw movedOn();
}

export function nextTurn(room: ServerRoom, turn: number, now: number = Date.now()): void {
  if (room.phase !== 'reveal' || room.currentTurn !== turn) throw movedOn();
  advance(room, now);
}

function graceLeft(player: ServerPlayer | undefined, now: number): number {
  if (!player) return 0;
  if (player.connected) return Infinity;
  return Math.max(0, (player.disconnectedAt ?? 0) + ABSENT_PLAYER_GRACE_MS - now);
}

function isAbsent(player: ServerPlayer | undefined, now: number): boolean {
  return graceLeft(player, now) === 0;
}

/** Times at which the letters of the current word are revealed. */
function hintTimes(room: ServerRoom): number[] {
  const total = room.drawSeconds * 1000;
  return room.hintPositions.map((_, index) => room.deadline! - total * (1 - HINT_TIMES[index]!));
}

export function revealedPositions(room: ServerRoom, now: number): number[] {
  if (room.phase !== 'drawing') return [];
  const times = hintTimes(room);
  return room.hintPositions.filter((_, index) => now >= times[index]!);
}

/** Everyone was gone and someone is back: nobody should return to an expired clock. */
export function resumeClock(room: ServerRoom, now: number = Date.now()): void {
  if (room.deadline !== null) room.deadline = Math.max(room.deadline, now + MIN_RESUME_MS);
}

/**
 * Moves the match on when a clock has run out or the awaited players stay away.
 * Returns when to check again, or null when only a player can move the game on.
 */
export function settleRoom(room: ServerRoom, now: number = Date.now()): number | null {
  // Without anyone watching, the match pauses; `resumeClock` continues it.
  if (!room.players.some((player) => player.connected)) return null;
  for (;;) {
    if (room.deadline === null) return null;
    const timeLeft = room.deadline - now;
    const drawer = findPlayer(room, room.drawerId ?? '');

    if (room.phase === 'reveal') {
      if (timeLeft > 0) return timeLeft;
      advance(room, now);
    } else if (room.phase === 'choosing') {
      const drawerGrace = graceLeft(drawer, now);
      if (drawerGrace === 0) {
        advance(room, now);
      } else if (timeLeft > 0) {
        return Math.min(timeLeft, drawerGrace);
      } else if (drawer!.connected) {
        beginDrawing(room, room.choices[Math.floor(Math.random() * room.choices.length)]!, now);
      } else {
        return drawerGrace;
      }
    } else {
      const waiting = room.players.filter(
        (player) => player.id !== room.drawerId && !player.solved && !isAbsent(player, now)
      );
      const anyoneSolved = room.players.some((player) => player.solved);
      if (waiting.length === 0) finishDrawing(room, anyoneSolved ? 'solved' : 'left', now);
      else if (timeLeft <= 0) finishDrawing(room, 'time', now);
      else if (isAbsent(drawer, now)) finishDrawing(room, 'left', now);
      else
        return Math.min(
          timeLeft,
          graceLeft(drawer, now),
          ...waiting.map((player) => graceLeft(player, now)),
          ...hintTimes(room)
            .map((time) => time - now)
            .filter((left) => left > 0)
        );
    }
  }
}
