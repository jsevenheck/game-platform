import { nanoid } from 'nanoid';
import {
  DRAWING_TURNS_PER_PLAYER,
  MAX_PLAYERS,
  MAX_TOTAL_ROUNDS,
  MIN_PLAYERS,
  MIN_TOTAL_ROUNDS,
  MIN_VOTES_TO_SKIP,
} from '../../../core/src/constants';
import { normalizeStroke } from '../../../core/src/drawing';
import type { Phase, ServerRoom } from '../../../core/src/types';
import { isPlayerAbsent } from '../../../../../apps/platform/server/party/gameAuth';
import { findPlayer } from '../models/room';
import { getTopicLibrary, pickRandomTopics, topicMatchesGuess } from '../utils/topicLibrary';
import { getVoteLeaders, toRoundResult } from './scoreManager';

export class KritzelagentError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'KritzelagentError';
  }
}

export function connectedPlayers(room: ServerRoom) {
  return room.players.filter((player) => player.connected);
}

export function currentDrawingPlayerId(room: ServerRoom): string | null {
  if (room.phase !== 'drawing' || room.drawingOrder.length === 0) return null;
  return room.drawingOrder[room.drawingTurn % room.drawingOrder.length] ?? null;
}

/** Round participants the match still waits for (dropped players keep a short grace period). */
function awaitedRoundPlayers(room: ServerRoom) {
  return room.players.filter(
    (player) => !isPlayerAbsent(player) && room.drawingOrder.includes(player.id)
  );
}

export function allConnectedPlayersDrew(room: ServerRoom): boolean {
  const players = awaitedRoundPlayers(room);
  return (
    players.length > 0 &&
    players.every((player) => player.strokesSubmitted >= DRAWING_TURNS_PER_PLAYER)
  );
}

export function allConnectedPlayersVoted(room: ServerRoom): boolean {
  const players = awaitedRoundPlayers(room);
  // Self-votes are forbidden. With fewer than two available participants there
  // can be no further legal ballot; resolve using any votes already cast.
  return players.length < 2 || players.every((player) => room.votes.has(player.id));
}

function prepareTopicDeck(room: ServerRoom): void {
  const deck = pickRandomTopics(room.totalRounds, room.locale, room.seenTopicIds);
  if (deck.length < room.totalRounds) {
    throw new KritzelagentError(
      `Need ${room.totalRounds} unique topics, library has ${deck.length}`
    );
  }
  room.topicDeck = deck;
}

function resetRoundState(room: ServerRoom): void {
  room.topic = room.topicDeck[room.currentRound - 1] ?? null;
  if (!room.topic) throw new KritzelagentError('Topic deck exhausted');
  room.seenTopicIds.add(room.topic.id);
  const connected = connectedPlayers(room);
  room.agentId = connected[Math.floor(Math.random() * connected.length)]?.id ?? null;
  room.strokes = [];
  room.votes.clear();
  room.roundResult = null;
  room.drawingOrder = connected.map((player) => player.id);
  for (let index = room.drawingOrder.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [room.drawingOrder[index], room.drawingOrder[swapIndex]] = [
      room.drawingOrder[swapIndex]!,
      room.drawingOrder[index]!,
    ];
  }
  room.drawingTurn = 0;
  for (const player of room.players) {
    player.strokesSubmitted = 0;
    player.hasVoted = false;
  }
  room.phase = 'drawing';
}

/** Host picks how many rounds to play; only possible before the game starts. */
export function setTotalRounds(room: ServerRoom, totalRounds: number): void {
  if (room.phase !== 'lobby')
    throw new KritzelagentError(`Cannot change rounds in phase ${room.phase}`);
  const maxRounds = Math.min(MAX_TOTAL_ROUNDS, getTopicLibrary(room.locale).length);
  if (!Number.isInteger(totalRounds) || totalRounds < MIN_TOTAL_ROUNDS || totalRounds > maxRounds) {
    throw new KritzelagentError(
      `Rounds must be a whole number between ${MIN_TOTAL_ROUNDS} and ${maxRounds}`
    );
  }
  room.totalRounds = totalRounds;
}

export function startGame(room: ServerRoom): void {
  if (room.phase !== 'lobby')
    throw new KritzelagentError(`Cannot start game in phase ${room.phase}`);
  const players = connectedPlayers(room);
  if (players.length < MIN_PLAYERS) {
    throw new KritzelagentError(
      `Need at least ${MIN_PLAYERS} connected players to start, have ${players.length}`
    );
  }
  if (room.players.length > MAX_PLAYERS) {
    throw new KritzelagentError(`Too many players (max ${MAX_PLAYERS})`);
  }
  for (const player of room.players) room.scores.set(player.id, 0);
  room.currentRound = 1;
  prepareTopicDeck(room);
  resetRoundState(room);
}

function advanceDrawingTurn(room: ServerRoom): void {
  if (allConnectedPlayersDrew(room)) {
    // Any remaining scheduled slots belong to unavailable players and are forfeited.
    room.drawingTurn = room.drawingOrder.length * DRAWING_TURNS_PER_PLAYER;
    room.phase = 'voting';
    return;
  }

  const totalTurns = room.drawingOrder.length * DRAWING_TURNS_PER_PLAYER;
  while (room.drawingTurn < totalTurns) {
    const playerId = room.drawingOrder[room.drawingTurn % room.drawingOrder.length];
    const player = playerId ? findPlayer(room, playerId) : undefined;
    if (player && !isPlayerAbsent(player) && player.strokesSubmitted < DRAWING_TURNS_PER_PLAYER)
      return;
    room.drawingTurn += 1;
  }

  // The fixed round schedule is exhausted. Disconnected slots are forfeited,
  // not owed as make-up turns after a resume. Stroke counts can therefore be <2.
  room.phase = 'voting';
}

function resolveVotingIfReady(room: ServerRoom): void {
  if (room.phase !== 'voting' || !allConnectedPlayersVoted(room)) return;
  closeVoting(room);
}

function closeVoting(room: ServerRoom): void {
  const leaders = getVoteLeaders(room.votes);
  const agentWasCaught = leaders.length === 1 && leaders[0] === room.agentId;
  const agentPresent = awaitedRoundPlayers(room).some((player) => player.id === room.agentId);

  if (agentWasCaught && agentPresent) {
    room.phase = 'agentGuess';
    return;
  }

  // A disconnected caught agent cannot submit the private guess. Treat the
  // missing guess as incorrect so the remaining players are not stranded.
  resolveVotes(room, agentWasCaught ? false : null);
}

/** Re-evaluate phase completion once a dropped player's grace period is over. */
export function recheckAfterDisconnect(room: ServerRoom): void {
  if (room.phase === 'drawing') advanceDrawingTurn(room);
  if (room.phase === 'voting') resolveVotingIfReady(room);
  if (
    room.phase === 'agentGuess' &&
    !awaitedRoundPlayers(room).some((player) => player.id === room.agentId)
  ) {
    resolveVotes(room, false);
  }
}

/**
 * Host goes on without whoever the step waits for: the active artist loses this
 * stroke, missing votes do not count, a missing agent guess counts as wrong.
 */
export function skipWaiting(room: ServerRoom, phase: Phase, round: number, turn: number): void {
  if (room.phase !== phase || room.currentRound !== round || room.drawingTurn !== turn)
    throw new KritzelagentError('The game has already moved on');
  if (room.phase === 'drawing') {
    room.drawingTurn += 1;
    advanceDrawingTurn(room);
    resolveVotingIfReady(room);
  } else if (room.phase === 'voting') {
    if (room.votes.size < MIN_VOTES_TO_SKIP)
      throw new KritzelagentError(`At least ${MIN_VOTES_TO_SKIP} player must have voted first`);
    closeVoting(room);
  } else if (room.phase === 'agentGuess') {
    resolveVotes(room, false);
  } else {
    throw new KritzelagentError(`Cannot skip waiting in phase ${room.phase}`);
  }
}

export function submitStroke(room: ServerRoom, playerId: string, points: unknown): void {
  if (room.phase !== 'drawing') {
    throw new KritzelagentError(`Cannot submit stroke in phase ${room.phase}`);
  }
  const player = findPlayer(room, playerId);
  const activePlayerId = currentDrawingPlayerId(room);
  if (!player || !player.connected)
    throw new KritzelagentError('Player is not connected in this room');
  if (activePlayerId !== playerId) throw new KritzelagentError('It is not your drawing turn');
  if (player.strokesSubmitted >= DRAWING_TURNS_PER_PLAYER) {
    throw new KritzelagentError('You already drew all strokes this round');
  }
  const normalized = normalizeStroke(points);
  if (!normalized) throw new KritzelagentError('Invalid stroke');

  room.strokes.push({
    id: nanoid(10),
    playerId,
    turn: room.drawingTurn,
    points: normalized,
  });
  player.strokesSubmitted += 1;
  room.drawingTurn += 1;
  advanceDrawingTurn(room);
  resolveVotingIfReady(room);
}

function resolveVotes(room: ServerRoom, agentGuessCorrect: boolean | null): void {
  if (!room.topic || !room.agentId) throw new KritzelagentError('Round assignment is missing');
  const voteLeaders = getVoteLeaders(room.votes);
  const result = toRoundResult({
    agentId: room.agentId,
    artistIds: room.players
      .filter((player) => room.drawingOrder.includes(player.id) && player.id !== room.agentId)
      .map((player) => player.id),
    voteLeaders,
    agentGuessCorrect,
    topic: room.topic.topic,
  });
  room.roundResult = result;
  for (const [playerId, delta] of Object.entries(result.scoreDeltas)) {
    room.scores.set(playerId, (room.scores.get(playerId) ?? 0) + delta);
  }
  room.phase = 'reveal';
}

export function submitVote(room: ServerRoom, playerId: string, targetId: string): void {
  if (room.phase !== 'voting')
    throw new KritzelagentError(`Cannot submit vote in phase ${room.phase}`);
  const player = findPlayer(room, playerId);
  const target = findPlayer(room, targetId);
  if (!player?.connected) throw new KritzelagentError('Player is not connected in this room');
  // A dropped participant stays votable: the agent must not escape by disconnecting.
  if (!target || !room.drawingOrder.includes(playerId) || !room.drawingOrder.includes(targetId))
    throw new KritzelagentError('Player is not participating in this round');
  if (playerId === targetId) throw new KritzelagentError('You cannot vote for yourself');
  if (room.votes.has(playerId)) throw new KritzelagentError('You already voted this round');

  room.votes.set(playerId, targetId);
  player.hasVoted = true;
  resolveVotingIfReady(room);
}

export function submitAgentGuess(room: ServerRoom, playerId: string, guess: string): void {
  if (room.phase !== 'agentGuess')
    throw new KritzelagentError(`Cannot guess in phase ${room.phase}`);
  if (playerId !== room.agentId) throw new KritzelagentError('Only the Kritzelagent can guess');
  if (!guess.trim() || guess.trim().length > 120)
    throw new KritzelagentError('Invalid topic guess');
  if (!room.topic) throw new KritzelagentError('Round topic is missing');
  resolveVotes(room, topicMatchesGuess(room.topic.topic, guess));
}

export function nextRound(room: ServerRoom): void {
  if (room.phase !== 'reveal') throw new KritzelagentError(`Cannot advance in phase ${room.phase}`);
  if (room.currentRound >= room.totalRounds) {
    room.phase = 'ended';
    return;
  }
  room.currentRound += 1;
  resetRoundState(room);
}

export function restartGame(room: ServerRoom): void {
  if (room.phase !== 'ended' && room.phase !== 'reveal') {
    throw new KritzelagentError(`Cannot restart in phase ${room.phase}`);
  }
  room.currentRound = 0;
  room.topic = null;
  room.topicDeck = [];
  room.agentId = null;
  room.strokes = [];
  room.votes.clear();
  room.roundResult = null;
  room.drawingOrder = [];
  room.drawingTurn = 0;
  for (const player of room.players) {
    player.strokesSubmitted = 0;
    player.hasVoted = false;
  }
  for (const player of room.players) room.scores.set(player.id, 0);
  room.phase = 'lobby';
}
