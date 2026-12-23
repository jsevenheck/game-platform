import { defineStore } from 'pinia';
import type { RoomView, StoredSession } from '@shared/types';

export type DrawnCardInfo =
  | { kind: 'number'; value: number }
  | { kind: 'modifierAdd'; bonus: number }
  | { kind: 'modifierX2' }
  | { kind: 'action'; action: 'freeze' | 'flipThree' | 'secondChance' };

export interface ActionAnnouncement {
  drawerName: string;
  action: 'freeze' | 'flipThree' | 'secondChance';
  targetName: string;
  isSelf: boolean; // drawer === target
}

let _drawnCardTimer: ReturnType<typeof setTimeout> | null = null;
let _announcementTimer: ReturnType<typeof setTimeout> | null = null;

const SESSION_KEY = 'flip7.session';

export const useGameStore = defineStore('flip7-game', {
  state: () => ({
    room: null as RoomView | null,
    roomCode: '',
    playerId: '',
    playerName: '',
    resumeToken: '',
    drawnCard: null as DrawnCardInfo | null,
    /** null = local player drew the card; string = another player's display name */
    drawnCardDrawerName: null as string | null,
    /** Increments on every new draw — used as :key on CardDrawToast to force
     *  component remount and restart the CSS animation even when a previous
     *  toast is still visible (e.g. action-card toast still playing when the
     *  next number card is drawn). */
    drawnCardKey: 0,
    actionAnnouncement: null as ActionAnnouncement | null,
  }),
  getters: {
    self: (state) => state.room?.players.find((p) => p.id === state.playerId),
    isHost(): boolean {
      return this.self?.isHost ?? false;
    },
    isOwner: (state) => state.room?.ownerId === state.playerId,
    phase: (state) => state.room?.phase ?? 'lobby',
    currentRound: (state) => state.room?.currentRound ?? null,
    myRoundPlayer(): import('@shared/types').RoundPlayerView | null {
      const round = this.room?.currentRound;
      if (!round || !this.playerId) return null;
      return round.players.find((rp) => rp.playerId === this.playerId) ?? null;
    },
    isMyTurn(): boolean {
      const round = this.room?.currentRound;
      if (!round || !this.playerId) return false;
      return round.currentTurnPlayerId === this.playerId;
    },
    hasPendingActionToResolve(): boolean {
      const round = this.room?.currentRound;
      if (!round || !this.playerId) return false;
      return round.pendingAction?.drawerId === this.playerId;
    },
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
    setDrawnCard(card: DrawnCardInfo, drawerName: string | null = null) {
      if (_drawnCardTimer) clearTimeout(_drawnCardTimer);
      this.drawnCardKey++;
      this.drawnCard = card;
      this.drawnCardDrawerName = drawerName;
      _drawnCardTimer = setTimeout(() => {
        this.drawnCard = null;
        this.drawnCardDrawerName = null;
        _drawnCardTimer = null;
      }, 2700);
    },
    setActionAnnouncement(ann: ActionAnnouncement) {
      if (_announcementTimer) clearTimeout(_announcementTimer);
      this.actionAnnouncement = ann;
      _announcementTimer = setTimeout(() => {
        this.actionAnnouncement = null;
        _announcementTimer = null;
      }, 3200);
    },
    clearSession() {
      // Cancel any in-flight toast timers so they don't fire on the reset store.
      if (_drawnCardTimer) {
        clearTimeout(_drawnCardTimer);
        _drawnCardTimer = null;
      }
      if (_announcementTimer) {
        clearTimeout(_announcementTimer);
        _announcementTimer = null;
      }
      try {
        localStorage.removeItem(SESSION_KEY);
      } catch {
        /* Storage can be blocked. */
      }
      this.$reset();
    },
  },
});
