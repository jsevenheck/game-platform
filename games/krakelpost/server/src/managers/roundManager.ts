import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import { pickUnseen } from '../../../../../apps/platform/server/party/partyMemory';
import {
  DEADLINE_GRACE_MS,
  DRAW_SECONDS_STEP,
  IDEAS_PER_PLAYER,
  MAX_CHAIN_LENGTH,
  MAX_DRAW_SECONDS,
  MAX_PLAYERS,
  MIN_CHAIN_LENGTH,
  MIN_DRAW_SECONDS,
  MIN_PLAYERS,
  MIN_RESUME_MS,
  TEXT_SECONDS,
} from '../../../core/src/constants';
import { normalizeDrawing } from '../../../core/src/drawing';
import { normalizeText } from '../../../core/src/text';
import type {
  ServerPlayer,
  ServerRoom,
  Settings,
  SheetContent,
  Task,
} from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { getIdeas, shuffle } from '../utils/ideaLibrary';

export class KrakelpostError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KrakelpostError';
  }
}

export function updateSettings(room: ServerRoom, { chainLength, drawSeconds }: Settings): void {
  if (room.phase !== 'lobby')
    throw new KrakelpostError(`Cannot change settings in phase ${room.phase}`);
  if (
    !Number.isInteger(chainLength) ||
    chainLength < MIN_CHAIN_LENGTH ||
    chainLength > MAX_CHAIN_LENGTH
  )
    throw new KrakelpostError(
      `Chain length must be a whole number between ${MIN_CHAIN_LENGTH} and ${MAX_CHAIN_LENGTH}`
    );
  if (
    drawSeconds % DRAW_SECONDS_STEP !== 0 ||
    drawSeconds < MIN_DRAW_SECONDS ||
    drawSeconds > MAX_DRAW_SECONDS
  )
    throw new KrakelpostError(
      `Drawing time must be between ${MIN_DRAW_SECONDS} and ${MAX_DRAW_SECONDS} seconds`
    );
  room.settings = { chainLength, drawSeconds };
}

/** Milliseconds until a dropped player no longer holds up the match (0 = already ignored). */
function graceLeft(player: ServerPlayer, now: number): number {
  return Math.max(0, (player.disconnectedAt ?? 0) + ABSENT_PLAYER_GRACE_MS - now);
}

export function startGame(room: ServerRoom, now: number = Date.now()): void {
  if (room.phase !== 'lobby') throw new KrakelpostError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new KrakelpostError(`Need at least ${MIN_PLAYERS} connected players to start`);
  // Someone who is just reloading still takes part; someone who left does not.
  const participants = room.players.filter(
    (player) => player.connected || graceLeft(player, now) > 0
  );
  if (participants.length > MAX_PLAYERS)
    throw new KrakelpostError(`Too many players (max ${MAX_PLAYERS})`);

  room.order = shuffle(participants.map((player) => player.id));
  room.chains = room.order.map(() => []);
  room.totalSteps = Math.min(room.settings.chainLength, room.order.length);
  const ideas = pickUnseen(
    getIdeas(room.locale),
    room.order.length * IDEAS_PER_PLAYER,
    room.seenIdeas,
    (idea) => idea
  );
  for (const idea of ideas) room.seenIdeas.add(idea);
  for (const [index, playerId] of room.order.entries())
    room.ideas.set(playerId, ideas.slice(index * IDEAS_PER_PLAYER, (index + 1) * IDEAS_PER_PLAYER));
  room.phase = 'playing';
  beginStep(room, 0, now);
}

/** The chain this player works on in the current step. Chains move on by one player per step. */
function chainOf(room: ServerRoom, playerId: string): number {
  const seat = room.order.indexOf(playerId);
  if (seat < 0) return -1;
  return (seat - room.step + room.order.length) % room.order.length;
}

/**
 * The task follows from the chain's last sheet, not from the step number. When
 * somebody misses a step, the next player simply gets the same sheet instead,
 * so a chain never breaks.
 */
export function getTask(room: ServerRoom, playerId: string): Task | null {
  const chain = room.phase === 'playing' ? room.chains[chainOf(room, playerId)] : undefined;
  if (!chain) return null;
  const last = chain.at(-1);
  if (!last) return { kind: 'write', ideas: room.ideas.get(playerId) ?? [] };
  return last.kind === 'text'
    ? { kind: 'draw', text: last.text }
    : { kind: 'describe', strokes: last.strokes };
}

function beginStep(room: ServerRoom, step: number, now: number): void {
  room.step = step;
  room.submissions.clear();
  // After an absence some players may draw while others write.
  const seconds = Math.max(
    ...room.order.map((id) =>
      getTask(room, id)?.kind === 'draw' ? room.settings.drawSeconds : TEXT_SECONDS
    )
  );
  room.deadline = now + seconds * 1000;
}

/** Common checks for both kinds of entries. Returns the task the entry has to fit. */
function requireOpenTask(room: ServerRoom, playerId: string, step: number): Task {
  if (room.phase !== 'playing' || room.step !== step)
    throw new KrakelpostError('The game has already moved on');
  if (!findPlayer(room, playerId)?.connected)
    throw new KrakelpostError('Player is not connected to this room');
  const task = getTask(room, playerId);
  if (!task) throw new KrakelpostError('You are not part of this match');
  if (room.submissions.has(playerId)) throw new KrakelpostError('Sheet already submitted');
  return task;
}

export function submitText(room: ServerRoom, playerId: string, step: number, raw: unknown): void {
  if (requireOpenTask(room, playerId, step).kind === 'draw')
    throw new KrakelpostError('This sheet needs a drawing');
  const text = normalizeText(raw);
  if (!text) throw new KrakelpostError('Please enter a valid text');
  room.submissions.set(playerId, { kind: 'text', text });
}

export function submitDrawing(
  room: ServerRoom,
  playerId: string,
  step: number,
  raw: unknown
): void {
  if (requireOpenTask(room, playerId, step).kind !== 'draw')
    throw new KrakelpostError('This sheet needs a text');
  const strokes = normalizeDrawing(raw);
  if (!strokes) throw new KrakelpostError('Please hand in a valid drawing');
  room.submissions.set(playerId, { kind: 'drawing', strokes });
}

/** Whether the match does not wait for this player (spectators have nothing to do). */
export function isPlayerDone(room: ServerRoom, playerId: string): boolean {
  if (room.phase !== 'playing') return false;
  return room.submissions.has(playerId) || !room.order.includes(playerId);
}

function finishStep(room: ServerRoom, now: number): void {
  for (const playerId of room.order) {
    const chain = room.chains[chainOf(room, playerId)]!;
    const sheet: SheetContent | undefined = room.submissions.get(playerId);
    if (sheet) chain.push({ ...sheet, playerId });
    else if (room.step === 0)
      chain.push({
        kind: 'text',
        text: room.ideas.get(playerId)?.[0] ?? getIdeas(room.locale)[0]!,
        playerId: null,
      });
  }
  if (room.step + 1 < room.totalSteps) {
    beginStep(room, room.step + 1, now);
    return;
  }
  room.submissions.clear();
  room.deadline = null;
  room.phase = 'reveal';
  room.revealChain = 0;
  room.revealedSheets = 1;
}

/**
 * Ends every step that is complete or out of time.
 *
 * Returns the milliseconds after which the room must be settled again, or null
 * when only a player action or a reconnect can change something.
 */
export function settleRoom(room: ServerRoom, now: number = Date.now()): number | null {
  while (room.phase === 'playing') {
    const participants = room.players.filter((player) => room.order.includes(player.id));
    if (!participants.some((player) => player.connected)) {
      // Nobody is there (e.g. all phones locked): stop the clock.
      if (room.deadline !== null) room.pausedMs = Math.max(0, room.deadline - now);
      room.deadline = null;
      return null;
    }
    room.deadline ??= now + Math.max(room.pausedMs, MIN_RESUME_MS);

    const timeLeft = room.deadline + DEADLINE_GRACE_MS - now;
    const missing = participants.filter((player) => !isPlayerDone(room, player.id));
    const waits = missing.map((player) =>
      player.connected ? timeLeft : Math.min(timeLeft, graceLeft(player, now))
    );
    const wait = Math.max(0, ...waits);
    if (wait > 0) return wait;
    finishStep(room, now);
  }
  return null;
}

/** Turns over the next sheet, moves to the next chain or ends the match. */
export function revealNext(room: ServerRoom, chainIndex: number, shown: number): void {
  if (room.phase !== 'reveal')
    throw new KrakelpostError(`Cannot turn over a sheet in phase ${room.phase}`);
  if (room.revealChain !== chainIndex || room.revealedSheets !== shown)
    throw new KrakelpostError('The game has already moved on');
  if (room.revealedSheets < room.chains[room.revealChain]!.length) {
    room.revealedSheets += 1;
  } else if (room.revealChain + 1 < room.chains.length) {
    room.revealChain += 1;
    room.revealedSheets = 1;
  } else {
    room.phase = 'ended';
  }
}
