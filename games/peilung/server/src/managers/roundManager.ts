import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import {
  MAX_PASSES,
  MAX_PLAYERS,
  MAX_TURN_POINTS,
  MIN_GUESSES_TO_SKIP,
  MIN_PASSES,
  MIN_PLAYERS,
  MIN_PLAYERS_VERSUS,
} from '../../../core/src/constants';
import {
  containsNumber,
  isValidGuess,
  normalizeClue,
  pickTarget,
  scoreTurn,
} from '../../../core/src/rules';
import type { Mode, Phase, ServerRoom } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { drawScale } from '../utils/scaleLibrary';

export class PeilungError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PeilungError';
  }
}

/** Only possible before the game starts. */
export function updateSettings(room: ServerRoom, passes: number, mode: string): void {
  if (room.phase !== 'lobby')
    throw new PeilungError(`Cannot change settings in phase ${room.phase}`);
  if (!Number.isInteger(passes) || passes < MIN_PASSES || passes > MAX_PASSES)
    throw new PeilungError(
      `Hints per player must be a whole number between ${MIN_PASSES} and ${MAX_PASSES}`
    );
  if (mode !== 'coop' && mode !== 'versus') throw new PeilungError('Unknown game mode');
  room.passes = passes;
  room.mode = mode satisfies Mode;
}

export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby') throw new PeilungError(`Cannot start game in phase ${room.phase}`);
  const connected = room.players.filter((player) => player.connected).length;
  if (connected < MIN_PLAYERS)
    throw new PeilungError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.mode === 'versus' && connected < MIN_PLAYERS_VERSUS)
    throw new PeilungError(
      `Playing against each other needs at least ${MIN_PLAYERS_VERSUS} connected players`
    );
  if (room.players.length > MAX_PLAYERS)
    throw new PeilungError(`Too many players (max ${MAX_PLAYERS})`);
  room.turnOrder = room.players.map((player) => player.id);
  room.totalRounds = room.turnOrder.length * room.passes;
  beginRound(room, 1);
}

export function getClueGiverId(room: ServerRoom): string | null {
  if (room.currentRound === 0) return null;
  return room.turnOrder[(room.currentRound - 1) % room.turnOrder.length] ?? null;
}

function beginRound(room: ServerRoom, round: number): void {
  room.currentRound = round;
  room.scale = drawScale(room.locale, room.seenScaleIds);
  room.scaleSwapped = false;
  room.target = pickTarget(Math.random());
  room.clue = null;
  room.guesses.clear();
  room.turnResult = null;
  room.phase = 'clue';
}

function requireTurn(room: ServerRoom, playerId: string, round: number): void {
  if (room.currentRound !== round) throw new PeilungError('The game has already moved on');
  if (!findPlayer(room, playerId)?.connected)
    throw new PeilungError('Player is not connected to this room');
}

function requireClueGiver(room: ServerRoom, playerId: string, round: number): void {
  requireTurn(room, playerId, round);
  if (getClueGiverId(room) !== playerId) throw new PeilungError('It is not your turn');
}

/** One new scale (and target) per turn, for pairs the clue giver has no idea for. */
export function swapScale(room: ServerRoom, playerId: string, round: number): void {
  if (room.phase !== 'clue') throw new PeilungError(`Cannot swap the scale in phase ${room.phase}`);
  requireClueGiver(room, playerId, round);
  if (room.scaleSwapped) throw new PeilungError('You can swap the scale only once per turn');
  room.scale = drawScale(room.locale, room.seenScaleIds);
  room.target = pickTarget(Math.random());
  room.scaleSwapped = true;
}

export function submitClue(
  room: ServerRoom,
  playerId: string,
  round: number,
  rawClue: unknown
): void {
  if (room.phase !== 'clue') throw new PeilungError(`Cannot give a hint in phase ${room.phase}`);
  requireClueGiver(room, playerId, round);
  const clue = normalizeClue(rawClue);
  if (!clue) throw new PeilungError('Please enter a valid hint');
  if (containsNumber(clue)) throw new PeilungError('Numbers are not allowed in the hint');
  room.clue = clue;
  room.phase = 'guessing';
}

export function submitGuess(
  room: ServerRoom,
  playerId: string,
  round: number,
  value: number
): void {
  if (room.phase !== 'guessing') throw new PeilungError(`Cannot guess in phase ${room.phase}`);
  requireTurn(room, playerId, round);
  if (getClueGiverId(room) === playerId)
    throw new PeilungError('You gave the hint, so you do not guess');
  if (room.guesses.has(playerId)) throw new PeilungError('Guess already submitted');
  if (!isValidGuess(value)) throw new PeilungError('Invalid position on the scale');
  room.guesses.set(playerId, value);
}

/** Whether the player has nothing left to do in the current phase. */
export function isPlayerDone(room: ServerRoom, playerId: string): boolean {
  return room.phase === 'guessing' && room.guesses.has(playerId);
}

/** Ids of the players the current phase waits for, connected or not. */
function getAwaitedIds(room: ServerRoom): string[] {
  const clueGiverId = getClueGiverId(room);
  if (room.phase === 'clue') return clueGiverId ? [clueGiverId] : [];
  if (room.phase !== 'guessing') return [];
  return room.players
    .map((player) => player.id)
    .filter((id) => id !== clueGiverId && !room.guesses.has(id));
}

/**
 * - `open`: a connected player still has to act, or nobody is connected.
 * - `grace`: only players who dropped a moment ago are missing.
 * - `complete`: the phase can end.
 */
export type StepState = 'open' | 'grace' | 'complete';

export function getStepState(room: ServerRoom, now: number = Date.now()): StepState {
  if (room.phase !== 'clue' && room.phase !== 'guessing') return 'open';
  if (!room.players.some((player) => player.connected)) return 'open';
  const awaited = getAwaitedIds(room).map((id) => findPlayer(room, id));
  if (awaited.some((player) => player?.connected)) return 'open';
  const recentlyDropped = awaited.some(
    (player) => player && now - (player.disconnectedAt ?? 0) < ABSENT_PLAYER_GRACE_MS
  );
  return recentlyDropped ? 'grace' : 'complete';
}

function finishGuessing(room: ServerRoom): void {
  const result = scoreTurn(room.target, room.guesses, getClueGiverId(room)!);
  if (result.guesses.length > 0) {
    for (const [playerId, points] of Object.entries(result.pointsGained))
      room.scores.set(playerId, (room.scores.get(playerId) ?? 0) + points);
    room.team.points += result.averagePoints;
    room.team.max += MAX_TURN_POINTS;
  }
  room.turnResult = result;
  room.phase = 'reveal';
}

function advance(room: ServerRoom): void {
  if (room.currentRound >= room.totalRounds) {
    room.phase = 'ended';
    room.scale = null;
    room.clue = null;
    room.turnResult = null;
  } else {
    beginRound(room, room.currentRound + 1);
  }
}

/** Without a hint there is nothing to guess: the turn is skipped. */
function finishStep(room: ServerRoom): void {
  if (room.phase === 'clue') advance(room);
  else if (room.phase === 'guessing') finishGuessing(room);
}

/** Ends every phase that is complete; may skip several absent clue givers in a row. */
export function settleRoom(room: ServerRoom, now: number = Date.now()): StepState {
  let state = getStepState(room, now);
  while (state === 'complete') {
    finishStep(room);
    state = getStepState(room, now);
  }
  return state;
}

/** Host moves on without the clue giver or without the missing guesses. */
export function skipWaiting(room: ServerRoom, phase: Phase, round: number): void {
  if (room.phase !== phase || room.currentRound !== round)
    throw new PeilungError('The game has already moved on');
  if (room.phase !== 'clue' && room.phase !== 'guessing')
    throw new PeilungError(`Cannot skip waiting in phase ${room.phase}`);
  if (room.phase === 'guessing' && room.guesses.size < MIN_GUESSES_TO_SKIP)
    throw new PeilungError(`At least ${MIN_GUESSES_TO_SKIP} player must have guessed first`);
  finishStep(room);
}

export function nextRound(room: ServerRoom): void {
  if (room.phase !== 'reveal') throw new PeilungError(`Cannot advance in phase ${room.phase}`);
  advance(room);
}
