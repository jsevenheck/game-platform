import { defineStore } from 'pinia';
import type { RoomView, StoredSession } from '@shared/types';

const SESSION_KEY = 'blackout.session';

export const useGameStore = defineStore('blackout-game', {
  state: () => ({
    room: null as RoomView | null,
    roomCode: '',
    playerId: '',
    playerName: '',
    resumeToken: '',
  }),
  getters: {
    self: (state) => state.room?.players.find((p) => p.id === state.playerId),
    isHost(): boolean {
      return this.self?.isHost ?? false;
    },
    isOwner: (state) => state.room?.ownerId === state.playerId,
    phase: (state) => state.room?.phase ?? 'lobby',
    isReader: (state) => state.room?.players.find((p) => p.id === state.playerId)?.isHost ?? false,
    currentRound: (state) => state.room?.currentRound,
  },
  actions: {
    setRoom(room: RoomView) {
      this.room = room;
      this.roomCode = room.code;
    },
    saveSession() {
      const session: StoredSession = {
        playerId: this.playerId,
        roomCode: this.roomCode,
        name: this.playerName,
        resumeToken: this.resumeToken,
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
    clearSession() {
      try {
        localStorage.removeItem(SESSION_KEY);
      } catch {
        /* Storage can be blocked. */
      }
      this.$reset();
    },
  },
});
