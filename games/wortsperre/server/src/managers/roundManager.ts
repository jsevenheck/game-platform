import { ABSENT_PLAYER_GRACE_MS } from '../../../../../apps/platform/server/party/gameAuth';
import {
  MAX_PLAYERS,
  MAX_ROUNDS,
  MAX_TURN_SECONDS,
  MIN_PLAYERS,
  MIN_ROUNDS,
  MIN_TEAM_SIZE,
  MIN_TURN_SECONDS,
} from '../../../core/src/constants';
import {
  TEAMS,
  countTurns,
  hasFullTeams,
  otherTeam,
  pointsFor,
  teamOfTurn,
} from '../../../core/src/rules';
import type { Outcome, ServerPlayer, ServerRoom, TeamId } from '../../../core/src/types';
import { findPlayer } from '../models/room';
import { drawCard } from '../utils/cardLibrary';

export class WortsperreError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WortsperreError';
  }
}

/** Only possible before the game starts. */
export function updateSettings(room: ServerRoom, rounds: number, turnSeconds: number): void {
  if (room.phase !== 'lobby')
    throw new WortsperreError(`Cannot change settings in phase ${room.phase}`);
  if (!Number.isInteger(rounds) || rounds < MIN_ROUNDS || rounds > MAX_ROUNDS)
    throw new WortsperreError(
      `Rounds must be a whole number between ${MIN_ROUNDS} and ${MAX_ROUNDS}`
    );
  if (
    !Number.isInteger(turnSeconds) ||
    turnSeconds < MIN_TURN_SECONDS ||
    turnSeconds > MAX_TURN_SECONDS
  )
    throw new WortsperreError(
      `Time per turn must be between ${MIN_TURN_SECONDS} and ${MAX_TURN_SECONDS} seconds`
    );
  room.rounds = rounds;
  room.turnSeconds = turnSeconds;
}

export function switchTeam(room: ServerRoom, playerId: string, team: string): void {
  if (room.phase !== 'lobby')
    throw new WortsperreError(`Cannot change teams in phase ${room.phase}`);
  if (team !== 'a' && team !== 'b') throw new WortsperreError('Unknown team');
  const player = findPlayer(room, playerId);
  if (player) player.team = team;
}

export function shuffleTeams(room: ServerRoom): void {
  if (room.phase !== 'lobby')
    throw new WortsperreError(`Cannot change teams in phase ${room.phase}`);
  const shuffled = [...room.players];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
  }
  // Connected players first, so offline ones do not leave a team too small to start.
  shuffled.sort((a, b) => Number(b.connected) - Number(a.connected));
  shuffled.forEach((player, index) => (player.team = TEAMS[index % 2]!));
}

export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby') throw new WortsperreError(`Cannot start game in phase ${room.phase}`);
  if (room.players.filter((player) => player.connected).length < MIN_PLAYERS)
    throw new WortsperreError(`Need at least ${MIN_PLAYERS} connected players to start`);
  if (room.players.length > MAX_PLAYERS)
    throw new WortsperreError(`Too many players (max ${MAX_PLAYERS})`);
  if (!hasFullTeams(room.players))
    throw new WortsperreError(`Each team needs at least ${MIN_TEAM_SIZE} connected players`);
  const members = (team: TeamId) =>
    room.players.filter((player) => player.team === team).map((player) => player.id);
  room.turnOrder = { a: members('a'), b: members('b') };
  room.totalTurns = countTurns(room.rounds, room.turnOrder.a.length, room.turnOrder.b.length);
  prepareTurn(room, 1);
}

function prepareTurn(room: ServerRoom, turn: number): void {
  const order = room.turnOrder[teamOfTurn(turn)];
  room.currentTurn = turn;
  room.explainerId = order[Math.floor((turn - 1) / 2) % order.length]!;
  room.card = null;
  room.deadline = null;
  room.turnCards = [];
  room.phase = 'ready';
}

/** Ends the current turn: the next one gets ready, or the game is over. */
function advance(room: ServerRoom): void {
  if (room.currentTurn < room.totalTurns) {
    prepareTurn(room, room.currentTurn + 1);
    return;
  }
  room.phase = 'ended';
  room.explainerId = null;
  room.turnCards = [];
}

function requirePlayer(room: ServerRoom, playerId: string): ServerPlayer {
  const player = findPlayer(room, playerId);
  if (!player?.connected) throw new WortsperreError('Player is not connected to this room');
  return player;
}

/** The explainer starts the clock, so nobody loses time by looking away. */
export function startTurn(
  room: ServerRoom,
  playerId: string,
  turn: number,
  now: number = Date.now()
): void {
  if (room.phase !== 'ready' || room.currentTurn !== turn)
    throw new WortsperreError('The game has already moved on');
  requirePlayer(room, playerId);
  if (room.explainerId !== playerId) throw new WortsperreError('It is not your turn');
  room.deadline = now + room.turnSeconds * 1000;
  room.card = drawCard(room.locale, room.seenCardIds);
  room.phase = 'explaining';
}

function readOutcome(value: string): Exclude<Outcome, 'open'> {
  if (value !== 'correct' && value !== 'skipped' && value !== 'buzzed')
    throw new WortsperreError('Unknown card result');
  return value;
}

/** The explainer decides about right and skipped, only the other team may buzz. */
export function markCard(
  room: ServerRoom,
  playerId: string,
  cardId: string,
  rawOutcome: string,
  now: number = Date.now()
): void {
  const outcome = readOutcome(rawOutcome);
  if (room.phase !== 'explaining' || !room.card || room.card.id !== cardId || now >= room.deadline!)
    throw new WortsperreError('The game has already moved on');
  const player = requirePlayer(room, playerId);
  const team = teamOfTurn(room.currentTurn);
  const allowed =
    outcome === 'buzzed' ? player.team === otherTeam(team) : room.explainerId === playerId;
  if (!allowed) throw new WortsperreError('You cannot decide about this card');
  finishCard(room, outcome);
  room.card = drawCard(
    room.locale,
    room.seenCardIds,
    room.turnCards.map((card) => card.id)
  );
}

function finishCard(room: ServerRoom, outcome: Outcome): void {
  const card = room.card!;
  room.turnCards.push({ id: card.id, word: card.word, outcome });
  room.scores[teamOfTurn(room.currentTurn)] += pointsFor(outcome);
}

/** The host settles disputes once the clock has stopped. */
export function correctCard(room: ServerRoom, cardId: string, rawOutcome: string): void {
  const outcome = readOutcome(rawOutcome);
  if (room.phase !== 'turnEnd')
    throw new WortsperreError(`Cannot correct a card in phase ${room.phase}`);
  const played = room.turnCards.find((card) => card.id === cardId);
  if (!played) throw new WortsperreError('The game has already moved on');
  room.scores[teamOfTurn(room.currentTurn)] += pointsFor(outcome) - pointsFor(played.outcome);
  played.outcome = outcome;
}

/** A connected teammate takes over; without one the turn is lost. */
function replaceExplainer(room: ServerRoom): void {
  const order = room.turnOrder[teamOfTurn(room.currentTurn)];
  const start = order.indexOf(room.explainerId!);
  const next = [...order.slice(start + 1), ...order.slice(0, start)].find(
    (id) => findPlayer(room, id)?.connected
  );
  if (next) room.explainerId = next;
  else advance(room);
}

export function skipExplainer(room: ServerRoom, turn: number, explainerId: string): void {
  if (room.phase !== 'ready' || room.currentTurn !== turn || room.explainerId !== explainerId)
    throw new WortsperreError('The game has already moved on');
  replaceExplainer(room);
}

export function nextTurn(room: ServerRoom): void {
  if (room.phase !== 'turnEnd') throw new WortsperreError(`Cannot advance in phase ${room.phase}`);
  advance(room);
}

/**
 * Ends a turn whose time is up and replaces explainers who stay away.
 * Returns when to check again, or null when only a player can move the game on.
 */
export function settleRoom(room: ServerRoom, now: number = Date.now()): number | null {
  if (room.phase === 'explaining') {
    // The clock keeps running during a disconnect: the team hears everything in the room anyway.
    const timeLeft = room.deadline! - now;
    if (timeLeft > 0) return timeLeft;
    finishCard(room, 'open');
    room.card = null;
    room.deadline = null;
    room.phase = 'turnEnd';
    return null;
  }
  if (!room.players.some((player) => player.connected)) return null;
  while (room.phase === 'ready') {
    const explainer = findPlayer(room, room.explainerId!);
    if (explainer?.connected) return null;
    const graceLeft = (explainer?.disconnectedAt ?? 0) + ABSENT_PLAYER_GRACE_MS - now;
    if (graceLeft > 0) return graceLeft;
    replaceExplainer(room);
  }
  return null;
}
