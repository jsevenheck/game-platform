import { MIN_TEAM_SIZE } from './constants';
import type { Outcome, TeamId } from './types';

export const TEAMS: readonly TeamId[] = ['a', 'b'];

export function otherTeam(team: TeamId): TeamId {
  return team === 'a' ? 'b' : 'a';
}

export function pointsFor(outcome: Outcome): number {
  if (outcome === 'correct') return 1;
  return outcome === 'buzzed' ? -1 : 0;
}

/** The teams alternate and always get the same number of turns. */
export function teamOfTurn(turn: number): TeamId {
  return turn % 2 === 1 ? 'a' : 'b';
}

/** In a smaller team someone explains more often, so both teams get equally many turns. */
export function countTurns(rounds: number, sizeA: number, sizeB: number): number {
  return rounds * 2 * Math.max(sizeA, sizeB);
}

export function hasFullTeams(players: readonly { team: TeamId; connected: boolean }[]): boolean {
  return TEAMS.every(
    (team) =>
      players.filter((player) => player.team === team && player.connected).length >= MIN_TEAM_SIZE
  );
}
