import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DRAWING_TURNS_PER_PLAYER } from '@shared/constants';
import {
  __resetTopicFileReaderForTests,
  __resetTopicLibraryCacheForTests,
  __setTopicFileReaderForTests,
} from '../server/src/utils/topicLibrary';
import { privateAssignmentFor, buildRoomView } from '../server/src/managers/broadcastManager';
import {
  currentDrawingPlayerId,
  nextRound,
  recheckAfterDisconnect,
  setTotalRounds,
  startGame,
  submitAgentGuess,
  skipWaiting,
  submitStroke,
  submitVote,
} from '../server/src/managers/roundManager';
import {
  __resetRoomStoreForTests,
  attachPlayerToRoom,
  createRoom,
  findPlayer,
} from '../server/src/models/room';
import type { ServerRoom } from '../core/src/types';

beforeEach(() => {
  __resetRoomStoreForTests();
  vi.restoreAllMocks();
});

describe('setTotalRounds', () => {
  it('changes the number of rounds in the lobby', () => {
    const { room } = setupRoom();
    setTotalRounds(room, 7);
    expect(room.totalRounds).toBe(7);
    startGame(room);
    expect(room.topicDeck).toHaveLength(7);
  });

  it('rejects changes after the game has started', () => {
    const { room } = setupRoom();
    startGame(room);
    expect(() => setTotalRounds(room, 3)).toThrow('Cannot change rounds in phase drawing');
  });

  it.each([0, -2, 2.5, Number.NaN, 13, 500])('rejects %s rounds', (rounds) => {
    const { room } = setupRoom();
    expect(() => setTotalRounds(room, rounds)).toThrow('Rounds must be a whole number');
    expect(room.totalRounds).toBe(2);
  });

  it('never allows more rounds than the topic library holds', () => {
    __setTopicFileReaderForTests(() => 'category,topic\nA,Alpha\nB,Beta\nC,Gamma\n');
    try {
      const { room } = setupRoom();
      expect(() => setTotalRounds(room, 4)).toThrow(
        'Rounds must be a whole number between 1 and 3'
      );
      setTotalRounds(room, 3);
      expect(room.totalRounds).toBe(3);
    } finally {
      __resetTopicFileReaderForTests();
      __resetTopicLibraryCacheForTests();
    }
  });
});

function setupRoom(playerCount = 5): { room: ServerRoom; playerIds: string[] } {
  const room = createRoom('Host', { matchKey: `match-${Math.random()}`, totalRounds: 2 });
  const playerIds = [room.hostPlayerId];
  for (let index = 1; index < playerCount; index += 1) {
    playerIds.push(attachPlayerToRoom(room, `Player ${index}`).playerId);
  }
  return { room, playerIds };
}

const stroke = [
  { x: 0.1, y: 0.1 },
  { x: 0.2, y: 0.2 },
];

function finishDrawing(room: ServerRoom): void {
  const totalTurns = room.drawingOrder.length * DRAWING_TURNS_PER_PLAYER;
  for (let turn = 0; turn < totalTurns; turn += 1) {
    const playerId = currentDrawingPlayerId(room);
    expect(playerId).not.toBeNull();
    submitStroke(room, playerId!, stroke);
  }
}

describe('round lifecycle', () => {
  it('starts with a private assignment and a two-stroke drawing phase', () => {
    const { room, playerIds } = setupRoom();
    startGame(room);

    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(1);
    expect(room.topic).not.toBeNull();
    expect(room.agentId).toBeOneOf(playerIds);
    expect(room.drawingOrder).toHaveLength(playerIds.length);

    const publicView = buildRoomView(room);
    expect(publicView.revealedAgentId).toBeNull();
    expect(publicView.revealedTopic).toBeNull();

    const agentAssignment = privateAssignmentFor(room, room.agentId!);
    const artistId = playerIds.find((playerId) => playerId !== room.agentId)!;
    const artistAssignment = privateAssignmentFor(room, artistId);
    expect(agentAssignment).toEqual({
      category: room.topic!.category,
      topic: null,
      isAgent: true,
    });
    expect(artistAssignment).toEqual({
      category: room.topic!.category,
      topic: room.topic!.topic,
      isAgent: false,
    });
  });

  it('shuffles only connected players and repeats that order for both drawing passes', () => {
    const { room, playerIds } = setupRoom(6);
    findPlayer(room, playerIds.at(-1)!)!.connected = false;
    vi.spyOn(Math, 'random').mockReturnValue(0);

    startGame(room);

    const connectedIds = playerIds.slice(0, -1);
    const expectedOrder = [...connectedIds.slice(1), connectedIds[0]!];
    expect(room.drawingOrder).toEqual(expectedOrder);
    expect(new Set(room.drawingOrder)).toEqual(new Set(connectedIds));
    expect(room.players.map((player) => player.id)).toEqual(playerIds);

    const turns: string[] = [];
    for (let pass = 0; pass < DRAWING_TURNS_PER_PLAYER; pass += 1) {
      for (const playerId of expectedOrder) {
        expect(currentDrawingPlayerId(room)).toBe(playerId);
        turns.push(playerId);
        submitStroke(room, playerId, stroke);
      }
    }
    expect(turns).toEqual([...expectedOrder, ...expectedOrder]);
    expect(room.drawingOrder).toEqual(expectedOrder);
    expect(room.phase).toBe('voting');
    expect(findPlayer(room, playerIds.at(-1)!)!.strokesSubmitted).toBe(0);
    expect(
      room.players
        .filter((player) => player.connected)
        .every((player) => player.strokesSubmitted === DRAWING_TURNS_PER_PLAYER)
    ).toBe(true);
  });

  it.each([0, 0.9999])('reshuffles each round without forbidding repeats (random %s)', (random) => {
    const { room, playerIds } = setupRoom();
    const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0);
    startGame(room);
    const firstOrder = [...playerIds.slice(1), playerIds[0]!];
    expect(room.drawingOrder).toEqual(firstOrder);
    finishDrawing(room);
    const artistId = playerIds.find((playerId) => playerId !== room.agentId)!;
    for (const playerId of playerIds) {
      submitVote(room, playerId, playerId === artistId ? room.agentId! : artistId);
    }
    expect(room.phase).toBe('reveal');

    randomSpy.mockReturnValue(random);
    nextRound(room);

    expect(room.currentRound).toBe(2);
    expect(room.drawingOrder).toEqual(random === 0 ? firstOrder : playerIds);
    expect(currentDrawingPlayerId(room)).toBe(room.drawingOrder[0]);
    finishDrawing(room);
    expect(room.strokes.map((entry) => entry.playerId)).toEqual([
      ...room.drawingOrder,
      ...room.drawingOrder,
    ]);
    expect(room.phase).toBe('voting');
  });

  it("accepts only the active player's valid stroke and enters voting after the quorum", () => {
    const { room } = setupRoom();
    startGame(room);
    const active = currentDrawingPlayerId(room)!;
    const other = room.drawingOrder.find((playerId) => playerId !== active)!;

    expect(() => submitStroke(room, other, stroke)).toThrow('It is not your drawing turn');
    expect(() => submitStroke(room, active, [{ x: 0, y: 0 }])).toThrow('Invalid stroke');

    finishDrawing(room);
    expect(room.phase).toBe('voting');
    expect(room.strokes).toHaveLength(room.players.length * DRAWING_TURNS_PER_PLAYER);
    expect(room.players.every((player) => player.strokesSubmitted === 2)).toBe(true);
  });

  it.each([0, 1, 4, 5, 8, 9])(
    'forfeits a disconnected scheduled slot at turn %s without owing make-up strokes',
    (skipTurn) => {
      const { room } = setupRoom();
      startGame(room);
      for (let index = 0; index < skipTurn; index += 1)
        submitStroke(room, currentDrawingPlayerId(room)!, stroke);
      const skipped = findPlayer(room, currentDrawingPlayerId(room)!)!;
      skipped.connected = false;
      recheckAfterDisconnect(room);
      skipped.connected = true;
      for (let index = 0; index < 10 && room.phase === 'drawing'; index += 1)
        submitStroke(room, currentDrawingPlayerId(room)!, stroke);
      expect(room.phase).toBe('voting');
      expect(room.drawingTurn).toBeLessThanOrEqual(10);
      expect(skipped.strokesSubmitted).toBe(1);
      expect(room.strokes).toHaveLength(9);
      expect(currentDrawingPlayerId(room)).toBeNull();
    }
  );

  it('keeps a round-start absentee out of assignment, voting, targets and scoring until the next round', () => {
    const { room, playerIds } = setupRoom(6);
    const spectator = findPlayer(room, playerIds.at(-1)!)!;
    spectator.connected = false;
    startGame(room);
    spectator.connected = true;
    expect(privateAssignmentFor(room, spectator.id)).toBeNull();
    expect(
      buildRoomView(room).players.find((player) => player.id === spectator.id)?.participating
    ).toBe(false);
    finishDrawing(room);
    expect(room.phase).toBe('voting');
    expect(() => submitVote(room, spectator.id, room.agentId!)).toThrow('not participating');
    expect(() => submitVote(room, room.agentId!, spectator.id)).toThrow('not participating');
    const artist = room.drawingOrder.find((id) => id !== room.agentId)!;
    for (const id of room.drawingOrder)
      submitVote(room, id, id === room.agentId ? artist : room.agentId!);
    expect(room.phase).toBe('agentGuess');
    submitAgentGuess(room, room.agentId!, 'incorrect guess');
    expect(room.phase).toBe('reveal');
    expect(room.roundResult?.scoreDeltas).not.toHaveProperty(spectator.id);
    expect(room.scores.get(spectator.id)).toBe(0);
    nextRound(room);
    expect(room.drawingOrder).toContain(spectator.id);
    expect(privateAssignmentFor(room, spectator.id)).not.toBeNull();
  });

  it('completes an empty eligible quorum even if a connected spectator remains', () => {
    const { room, playerIds } = setupRoom(6);
    const spectator = findPlayer(room, playerIds.at(-1)!)!;
    spectator.connected = false;
    startGame(room);
    spectator.connected = true;
    for (const id of room.drawingOrder) {
      findPlayer(room, id)!.connected = false;
      recheckAfterDisconnect(room);
    }
    expect(room.phase).toBe('reveal');
    expect(currentDrawingPlayerId(room)).toBeNull();
    expect(room.roundResult?.scoreDeltas).not.toHaveProperty(spectator.id);
  });

  it.each([false, true])(
    'settles a lone remaining voter with no legal target (spectator %s)',
    (withSpectator) => {
      const { room, playerIds } = setupRoom(withSpectator ? 6 : 5);
      const spectator = withSpectator ? findPlayer(room, playerIds.at(-1)!)! : null;
      if (spectator) spectator.connected = false;
      startGame(room);
      finishDrawing(room);
      if (spectator) spectator.connected = true;
      for (const id of room.drawingOrder.slice(1)) {
        findPlayer(room, id)!.connected = false;
        recheckAfterDisconnect(room);
      }
      expect(room.phase).toBe('reveal');
      expect(room.votes.size).toBe(0);
      expect(room.roundResult?.agentCaught).toBe(false);
      if (spectator) expect(room.roundResult?.scoreDeltas).not.toHaveProperty(spectator.id);
    }
  );

  it('resolves an unattainable voting quorum immediately after the last drawing slot', () => {
    const { room, playerIds } = setupRoom(6);
    const spectator = findPlayer(room, playerIds.at(-1)!)!;
    spectator.connected = false;
    startGame(room);
    spectator.connected = true;
    const survivor = room.drawingOrder[0]!;
    for (const id of room.drawingOrder.slice(1)) {
      findPlayer(room, id)!.connected = false;
      recheckAfterDisconnect(room);
    }
    submitStroke(room, survivor, stroke);
    submitStroke(room, survivor, stroke);
    expect(room.phase).toBe('reveal');
    expect(room.strokes).toHaveLength(2);
    expect(room.votes.size).toBe(0);
    expect(room.roundResult?.scoreDeltas).not.toHaveProperty(spectator.id);
  });

  it('retains already-cast votes when the last possible target disappears', () => {
    const { room } = setupRoom();
    startGame(room);
    finishDrawing(room);
    const survivor = room.agentId!;
    const others = room.drawingOrder.filter((id) => id !== survivor);
    for (const id of others) submitVote(room, id, survivor);
    for (const id of others) {
      findPlayer(room, id)!.connected = false;
      recheckAfterDisconnect(room);
    }
    expect(room.votes.size).toBe(others.length);
    expect(room.phase).toBe('agentGuess');
    submitAgentGuess(room, survivor, 'incorrect guess');
    expect(room.phase).toBe('reveal');
    expect(room.roundResult?.agentCaught).toBe(true);
  });

  it('moves to agentGuess only for a unique agent vote leader, then reveals artist points on a miss', () => {
    const { room } = setupRoom();
    startGame(room);
    finishDrawing(room);

    const agentId = room.agentId!;
    const artistId = room.players.find((player) => player.id !== agentId)!.id;
    for (const player of room.players) {
      submitVote(room, player.id, player.id === agentId ? artistId : agentId);
    }

    expect(room.phase).toBe('agentGuess');
    submitAgentGuess(room, agentId, 'definitiv falsch');
    expect(room.phase).toBe('reveal');
    expect(room.roundResult?.agentCaught).toBe(true);
    expect(room.roundResult?.agentGuessed).toBe(false);
    expect(room.scores.get(agentId)).toBe(0);
    expect(room.scores.get(artistId)).toBe(1);
    expect(buildRoomView(room).revealedTopic).toBe(room.topic!.topic);
  });

  it('does not resolve tied top votes as an agent catch', () => {
    const { room } = setupRoom(6);
    startGame(room);
    finishDrawing(room);

    const leftId = room.players[0]!.id;
    const rightId = room.players[1]!.id;
    let leftVotes = 0;
    let rightVotes = 0;
    for (const player of room.players) {
      let targetId: string;
      if (player.id === leftId) targetId = rightId;
      else if (player.id === rightId) targetId = leftId;
      else if (leftVotes <= rightVotes) targetId = leftId;
      else targetId = rightId;
      submitVote(room, player.id, targetId);
      if (targetId === leftId) leftVotes += 1;
      else rightVotes += 1;
    }

    expect(leftVotes).toBe(rightVotes);
    expect(room.phase).toBe('reveal');
    expect(room.roundResult?.agentCaught).toBe(false);
    expect(room.scores.get(room.agentId!)).toBe(2);
  });

  it('advances after reveal and finishes after the configured number of rounds', () => {
    const { room } = setupRoom();
    startGame(room);
    finishDrawing(room);
    const targetId =
      room.players[0]!.id === room.agentId ? room.players[1]!.id : room.players[0]!.id;
    for (const [index, player] of room.players.entries()) {
      const voteTarget =
        player.id === targetId ? room.players[(index + 1) % room.players.length]!.id : targetId;
      submitVote(room, player.id, voteTarget);
    }
    if (room.phase === 'agentGuess') submitAgentGuess(room, room.agentId!, room.topic!.topic);
    expect(room.phase).toBe('reveal');

    nextRound(room);
    expect(room.phase).toBe('drawing');
    expect(room.currentRound).toBe(2);
    expect(room.strokes).toHaveLength(0);
  });

  it('resolves voting when the last unsubmitted voter disconnects', () => {
    const { room } = setupRoom();
    startGame(room);
    finishDrawing(room);

    const missingVoter = room.players.at(-1)!;
    const targetId = room.players.find(
      (player) => player.id !== room.agentId && player.id !== missingVoter.id
    )!.id;
    const alternateTarget = room.players.find(
      (player) => player.id !== targetId && player.id !== missingVoter.id
    )!.id;
    for (const player of room.players.slice(0, -1)) {
      submitVote(room, player.id, player.id === targetId ? alternateTarget : targetId);
    }
    expect(room.phase).toBe('voting');

    missingVoter.connected = false;
    recheckAfterDisconnect(room);

    expect(room.phase).toBe('reveal');
    expect(room.roundResult).not.toBeNull();
  });

  it('resolves a caught agent as a miss when that agent disconnects before guessing', () => {
    const { room } = setupRoom();
    startGame(room);
    finishDrawing(room);

    const agentId = room.agentId!;
    const agent = findPlayer(room, agentId)!;
    const artistTarget = room.players.find((player) => player.id !== agentId)!.id;
    for (const player of room.players) {
      submitVote(room, player.id, player.id === agentId ? artistTarget : agentId);
    }
    expect(room.phase).toBe('agentGuess');

    agent.connected = false;
    recheckAfterDisconnect(room);

    expect(room.phase).toBe('reveal');
    expect(room.roundResult?.agentCaught).toBe(true);
    expect(room.roundResult?.agentGuessed).toBe(false);
  });
});

describe('room model smoke', () => {
  it('keeps disconnect state visible and can find players', () => {
    const { room, playerIds } = setupRoom();
    findPlayer(room, playerIds[1]!)!.connected = false;
    expect(findPlayer(room, playerIds[1]!)?.connected).toBe(false);
    expect(() => startGame(room)).toThrow('Need at least 5 connected players');
  });
});

describe('skipWaiting', () => {
  it('forfeits one stroke and lets the artist draw again on the next pass', () => {
    const { room } = setupRoom();
    startGame(room);
    const idle = currentDrawingPlayerId(room)!;
    skipWaiting(room, 'drawing', 1, 0);
    expect(currentDrawingPlayerId(room)).not.toBe(idle);
    expect(() => skipWaiting(room, 'drawing', 1, 0)).toThrow('The game has already moved on');
    for (let turn = 1; turn < 5; turn += 1)
      submitStroke(room, currentDrawingPlayerId(room)!, stroke);
    expect(currentDrawingPlayerId(room)).toBe(idle);
    for (let turn = 5; turn < 10; turn += 1) skipWaiting(room, 'drawing', 1, turn);
    expect(room.phase).toBe('voting');
  });

  it('closes the vote with the votes that are in, then counts a missing guess as wrong', () => {
    const { room, playerIds } = setupRoom();
    startGame(room);
    finishDrawing(room);
    const skip = (phase: 'voting' | 'agentGuess') =>
      skipWaiting(room, phase, room.currentRound, room.drawingTurn);
    expect(() => skip('voting')).toThrow('At least 1 player must have voted first');
    submitVote(
      room,
      playerIds.find((id) => id !== room.agentId)!,
      room.agentId!
    );
    skip('voting');
    expect(room.phase).toBe('agentGuess');
    skip('agentGuess');
    expect(room.phase).toBe('reveal');
    expect(room.roundResult!.agentGuessed).toBe(false);
    expect(() => skipWaiting(room, 'reveal', 1, room.drawingTurn)).toThrow(
      'Cannot skip waiting in phase reveal'
    );
  });
});

it('does not repeat topics in the next match of the same party', () => {
  __setTopicFileReaderForTests(() => 'category,topic\nTiere,Hund\nTiere,Katze\n');
  try {
    const seenTopicIds = new Set<string>();
    const topics = ['one', 'two'].map((matchKey) => {
      const room = createRoom('Host', { matchKey, totalRounds: 1, seenTopicIds });
      for (let index = 1; index < 5; index += 1) attachPlayerToRoom(room, `P${index}`);
      startGame(room);
      return room.topic!.topic;
    });
    expect(topics.sort()).toEqual(['Hund', 'Katze']);
  } finally {
    __resetTopicFileReaderForTests();
    __resetTopicLibraryCacheForTests();
  }
});
