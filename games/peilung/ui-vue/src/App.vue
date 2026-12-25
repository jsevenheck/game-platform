<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { localizeError } from '@platform/i18n/serverError';
import type { Mode, RoomView } from '@shared/types';
import './i18n';
import { useGameStore } from './stores/game';
import { useSocket } from './composables/useSocket';
import Lobby from './components/Lobby.vue';
import ClueView from './components/ClueView.vue';
import GuessView from './components/GuessView.vue';
import RevealView from './components/RevealView.vue';
import GameOver from './components/GameOver.vue';

const props = withDefaults(
  defineProps<{
    wsNamespace?: string;
    sessionId?: string;
    playerName?: string;
    playerId?: string;
    joinToken?: string;
    isHost?: boolean;
    apiBaseUrl?: string;
  }>(),
  {
    wsNamespace: '/g/peilung',
    sessionId: '',
    playerName: '',
    playerId: '',
    joinToken: '',
    isHost: false,
    apiBaseUrl: '',
  }
);
const emit = defineEmits<{ 'phase-change': [phase: string] }>();
const { t } = useI18n();
const store = useGameStore();
const { socket, connected } = useSocket({
  apiBaseUrl: props.apiBaseUrl,
  sessionId: props.sessionId,
  joinToken: props.joinToken,
  playerId: props.playerId,
  wsNamespace: props.wsNamespace,
});
const joinState = ref<'connecting' | 'joining' | 'ready' | 'error'>('connecting');
const pending = ref<'start' | 'settings' | 'swap' | 'clue' | 'guess' | 'skip' | 'next' | null>(
  null
);
const phaseRegion = ref<HTMLElement | null>(null);
const joinAck = ref(false);
const roomSnapshot = ref(false);
const joinInFlight = ref(false);
let joinAttempt = 0;
let joinTimeout: ReturnType<typeof setTimeout> | undefined;

function fail(message: string) {
  joinInFlight.value = false;
  joinState.value = 'error';
  store.setError(message);
}
function joinRoom() {
  if (!connected.value) {
    socket.connect();
    return;
  }
  if (joinInFlight.value) return;
  const attempt = ++joinAttempt;
  joinInFlight.value = true;
  joinAck.value = false;
  roomSnapshot.value = false;
  joinState.value = 'joining';
  store.clearError();
  const saved = store.loadSession();
  if (joinTimeout) clearTimeout(joinTimeout);
  joinTimeout = setTimeout(() => {
    if (attempt === joinAttempt) fail(t('peilung.joinTimeout'));
  }, 8000);
  socket.emit(
    'autoJoinRoom',
    {
      sessionId: props.sessionId,
      playerId: props.playerId,
      joinToken: props.joinToken,
      resumeToken: saved?.sessionId === props.sessionId ? saved.resumeToken : undefined,
    },
    (response) => {
      if (attempt !== joinAttempt) return;
      if (!response.ok) {
        fail(response.error);
        return;
      }
      store.roomCode = response.roomCode;
      store.playerId = response.playerId;
      store.playerName = props.playerName;
      store.sessionId = props.sessionId;
      store.resumeToken = response.resumeToken;
      store.saveSession();
      if (joinTimeout) clearTimeout(joinTimeout);
      joinAck.value = true;
      joinInFlight.value = false;
      if (roomSnapshot.value) joinState.value = 'ready';
    }
  );
}
function action(
  name: NonNullable<typeof pending.value>,
  run: (done: (response: { ok: true } | { ok: false; error: string }) => void) => void
) {
  if (pending.value) return;
  pending.value = name;
  store.clearError();
  run((response) => {
    pending.value = null;
    if (response.ok) store.clearError();
    else store.setError(response.error);
  });
}
function startGame() {
  action('start', (done) => socket.emit('startGame', { roomCode: store.roomCode }, done));
}
function updateSettings(settings: { passes: number; mode: Mode }) {
  action('settings', (done) =>
    socket.emit('updateSettings', { roomCode: store.roomCode, ...settings }, done)
  );
}
const turn = () => ({ roomCode: store.roomCode, round: store.room?.currentRound ?? 0 });
function swapScale() {
  action('swap', (done) => socket.emit('swapScale', turn(), done));
}
function submitClue(clue: string) {
  action('clue', (done) => socket.emit('submitClue', { ...turn(), clue }, done));
}
function submitGuess(value: number) {
  action('guess', (done) => socket.emit('submitGuess', { ...turn(), value }, done));
}
function skipWaiting() {
  const room = store.room;
  if (!room) return;
  action('skip', (done) =>
    socket.emit(
      'skipWaiting',
      { roomCode: store.roomCode, phase: room.phase, round: room.currentRound },
      done
    )
  );
}
function nextRound() {
  action('next', (done) => socket.emit('nextRound', { roomCode: store.roomCode }, done));
}
function retry() {
  store.clearError();
  joinRoom();
}

const focusKey = computed(
  () => `${joinState.value}:${store.phase}:${store.room?.currentRound ?? 0}`
);
watch(focusKey, async () => {
  if (joinState.value !== 'ready') return;
  await nextTick();
  (
    phaseRegion.value?.querySelector<HTMLElement>('[data-phase-focus]') ?? phaseRegion.value
  )?.focus();
});
watch(
  () => store.phase,
  (phase) => emit('phase-change', phase)
);

onMounted(() => {
  socket.on('roomUpdate', (room: RoomView) => {
    store.setRoom(room);
    roomSnapshot.value = true;
    if (joinAck.value) joinState.value = 'ready';
  });
  socket.on('phaseChange', ({ phase }) => emit('phase-change', phase));
  socket.on('error', ({ message }) => store.setError(message));
  socket.on('connect', joinRoom);
  socket.on('disconnect', () => {
    joinAttempt += 1;
    joinInFlight.value = false;
    joinAck.value = false;
    roomSnapshot.value = false;
    joinState.value = 'connecting';
    // The ack of an action sent just before the drop never arrives.
    pending.value = null;
  });
  socket.on('connect_error', () => fail(t('peilung.connectionFailed')));
  socket.connect();
});
onBeforeUnmount(() => {
  if (joinTimeout) clearTimeout(joinTimeout);
  socket.off('roomUpdate');
  socket.off('phaseChange');
  socket.off('error');
  socket.off('connect', joinRoom);
  socket.off('disconnect');
  socket.off('connect_error');
});
</script>
<template>
  <main
    ref="phaseRegion"
    class="peilung-app"
    data-testid="peilung-app"
    aria-label="Peilung"
    tabindex="-1"
  >
    <div
      v-if="store.errorMessage"
      class="ui-panel peilung-error"
      role="alert"
      aria-live="assertive"
    >
      <span>{{ localizeError(store.errorMessage, 'peilung') }}</span><button
        class="ui-btn-secondary"
        type="button"
        @click="store.clearError"
      >
        {{ t('peilung.dismiss') }}
      </button>
    </div>
    <section
      v-if="joinState !== 'ready'"
      class="ui-panel"
      :role="joinState === 'error' ? 'alert' : 'status'"
      aria-live="polite"
    >
      <p>
        {{ joinState === 'error' ? t('peilung.connectionFailed') : t('peilung.connecting') }}
      </p>
      <button v-if="joinState === 'error'" class="ui-btn-primary mt-3" type="button" @click="retry">
        {{ t('peilung.reconnect') }}
      </button>
    </section>
    <Lobby
      v-else-if="store.phase === 'lobby' && store.room"
      :room="store.room"
      :is-host="store.isHost"
      :can-start="store.canStart"
      :pending="pending === 'start'"
      :settings-pending="pending === 'settings'"
      @start="startGame"
      @update-settings="updateSettings"
    />
    <ClueView
      v-else-if="store.phase === 'clue' && store.room"
      :key="`clue-${store.room.currentRound}`"
      :room="store.room"
      :my-id="store.playerId"
      :is-host="store.isHost"
      :pending="pending"
      @swap="swapScale"
      @submit="submitClue"
      @skip="skipWaiting"
    />
    <GuessView
      v-else-if="store.phase === 'guessing' && store.room"
      :key="`guess-${store.room.currentRound}`"
      :room="store.room"
      :my-id="store.playerId"
      :is-host="store.isHost"
      :pending="pending"
      @submit="submitGuess"
      @skip="skipWaiting"
    />
    <RevealView
      v-else-if="store.phase === 'reveal' && store.room"
      :room="store.room"
      :my-id="store.playerId"
      :is-host="store.isHost"
      :pending="pending === 'next'"
      @next="nextRound"
    />
    <GameOver
      v-else-if="store.phase === 'ended' && store.room"
      :room="store.room"
      :my-id="store.playerId"
    />
  </main>
</template>
<style scoped>
.peilung-app {
  display: flex;
  flex: 0 1 64rem;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  max-width: 64rem;
  min-width: 0;
  min-height: 100%;
  margin: 0 auto;
  padding: clamp(1rem, 4vw, 2rem);
  box-sizing: border-box;
  outline: none;
}
.peilung-app > * {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.peilung-app :deep(h2),
.peilung-app :deep(p),
.peilung-app :deep(li),
.peilung-app :deep(strong) {
  overflow-wrap: anywhere;
}
/* Short labels stay whole; the name next to them wraps instead. */
.peilung-app :deep(.ui-badge) {
  flex: none;
  overflow-wrap: normal;
}
.peilung-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  color: var(--color-danger);
  border-color: currentColor;
}
@media (max-width: 480px) {
  .peilung-app {
    padding: 4rem 0.75rem 1rem;
  }
}
</style>
