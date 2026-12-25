import { defineStore } from 'pinia';
import { MIN_PLAYERS, MIN_PLAYERS_VERSUS } from '@shared/constants';
import type { RoomView, StoredSession } from '@shared/types';

const SESSION_KEY = 'peilung.session';

export const useGameStore = defineStore('peilung-game', {
  state: () => ({
    room: null as RoomView | null,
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
      const needed = this.room?.mode === 'versus' ? MIN_PLAYERS_VERSUS : MIN_PLAYERS;
      const connected = this.room?.players.filter((player) => player.connected).length ?? 0;
      return connected >= needed && this.phase === 'lobby';
    },
  },
  actions: {
    setRoom(room: RoomView) {
      this.room = room;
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
