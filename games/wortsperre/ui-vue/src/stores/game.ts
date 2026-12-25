import { defineStore } from 'pinia';
import { MIN_PLAYERS } from '@shared/constants';
import { hasFullTeams } from '@shared/rules';
import type { RoomView, StoredSession } from '@shared/types';

const SESSION_KEY = 'wortsperre.session';

export const useGameStore = defineStore('wortsperre-game', {
  state: () => ({
    room: null as RoomView | null,
    /** Local time at which the current turn ends. */
    deadlineAt: null as number | null,
    sessionId: '',
    roomCode: '',
    playerId: '',
    playerName: '',
    resumeToken: '',
    errorMessage: '',
  }),
  getters: {
    self: (state) => state.room?.players.find((player) => player.id === state.playerId) ?? null,
    isHost(): boolean {
      return this.self?.isHost ?? false;
    },
    phase: (state) => state.room?.phase ?? 'lobby',
    canStart(): boolean {
      const connected = this.room?.players.filter((player) => player.connected) ?? [];
      return this.phase === 'lobby' && connected.length >= MIN_PLAYERS && hasFullTeams(connected);
    },
  },
  actions: {
    setRoom(room: RoomView) {
      this.room = room;
      this.deadlineAt = room.remainingMs === null ? null : Date.now() + room.remainingMs;
      this.roomCode = room.roomCode;
    },
    setError(message: string) {
      this.errorMessage = message;
    },
    clearError() {
      this.errorMessage = '';
    },
    saveSession() {
      const session: StoredSession = {
        playerId: this.playerId,
        roomCode: this.roomCode,
        name: this.playerName,
        resumeToken: this.resumeToken,
        sessionId: this.sessionId,
      };
      try {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      } catch {
        // Storage can be blocked; the match stays playable without it.
      }
    },
    loadSession(): StoredSession | null {
      try {
        const raw = localStorage.getItem(SESSION_KEY);
        return raw ? (JSON.parse(raw) as StoredSession) : null;
      } catch {
        return null;
      }
    },
  },
});
