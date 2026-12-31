<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { localizeError } from '@platform/i18n/serverError';
import type { BoardOp, GuessResult, RoomView } from '@shared/types';
import './i18n';
import { useGameStore } from './stores/game';
import { useBoard } from './composables/useBoard';
import { useSocket } from './composables/useSocket';
import Lobby from './components/Lobby.vue';
import ChoosingView from './components/ChoosingView.vue';
import DrawView from './components/DrawView.vue';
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
    wsNamespace: '/g/pinselblitz',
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
const pending = ref<'start' | 'settings' | 'choose' | 'guess' | 'skip' | 'next' | null>(null);
const phaseRegion = ref<HTMLElement | null>(null);
const joinAck = ref(false);
const roomSnapshot = ref(false);
const joinInFlight = ref(false);
const { board, version, generation, apply, replace } = useBoard();
const boardFull = ref(false);
/** Turn the local board belongs to. */
let boardTurn = 0;
let boardRequested = false;
const feedback = ref<{ result: GuessResult; text: string; n: number } | null>(null);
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
    if (attempt === joinAttempt) fail(t('pinselblitz.joinTimeout'));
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
      loadBoard();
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
function updateSettings(settings: { passes: number; drawSeconds: number }) {
  action('settings', (done) =>
    socket.emit('updateSettings', { roomCode: store.roomCode, ...settings }, done)
  );
}

/** The time ran out during the tap: nothing worth an alert. */
const MOVED_ON = 'The game has already moved on';
type Response = { ok: true } | { ok: false; error: string };
const ignoreLate =
  (done: (response: Response) => void) =>
  (response: Response): void =>
    done(!response.ok && response.error === MOVED_ON ? { ok: true } : response);
const currentTurn = () => ({ roomCode: store.roomCode, turn: store.room?.currentTurn ?? 0 });

function chooseWord(choice: number) {
  action('choose', (done) =>
    socket.emit('chooseWord', { ...currentTurn(), choice }, ignoreLate(done))
  );
}
function submitGuess(text: string) {
  const payload = { ...currentTurn(), text };
  action('guess', (done) =>
    socket.emit('submitGuess', payload, (response) => {
      if (response.ok && payload.turn === store.room?.currentTurn)
        feedback.value =
          response.result === 'correct'
            ? null
            : { result: response.result, text, n: (feedback.value?.n ?? 0) + 1 };
      ignoreLate(done)(response);
    })
  );
}
function skipTurn() {
  action('skip', (done) => socket.emit('skipTurn', currentTurn(), ignoreLate(done)));
}
function nextTurn() {
  action('next', (done) => socket.emit('nextTurn', currentTurn(), ignoreLate(done)));
}

/** Fetches the whole drawing after joining, or when a step got lost. */
function loadBoard() {
  if (boardRequested || !connected.value) return;
  boardRequested = true;
  socket.emit('getBoard', { roomCode: store.roomCode }, (response) => {
    boardRequested = false;
    if (!response.ok) return;
    boardTurn = response.turn;
    replace(response.board);
  });
}
/** The drawer sees each step at once; the server passes it on to the others. */
function drawStep(op: BoardOp): boolean {
  // A step made while the board is being replaced would be lost for the drawer only.
  if (!connected.value || boardRequested) return false;
  if (!apply(op)) {
    boardFull.value = op.type === 'start' || op.type === 'extend';
    return false;
  }
  boardFull.value = false;
  const payload = { ...currentTurn(), op };
  socket.emit('draw', payload, (response) => {
    if (!response.ok && response.error !== MOVED_ON) loadBoard();
  });
  return true;
}
function retry() {
  store.clearError();
  joinRoom();
}

const focusKey = computed(
  () => `${joinState.value}:${store.phase}:${store.room?.currentTurn ?? 0}`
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
    if (room.currentTurn !== boardTurn) {
      boardTurn = room.currentTurn;
      replace();
      boardFull.value = false;
      feedback.value = null;
    }
    store.setRoom(room);
    roomSnapshot.value = true;
    if (joinAck.value) joinState.value = 'ready';
  });
  socket.on('phaseChange', ({ phase }) => emit('phase-change', phase));
  socket.on('boardOp', ({ turn, op }) => {
    if (turn === boardTurn && !apply(op)) loadBoard();
  });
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
    boardRequested = false;
  });
  socket.on('connect_error', () => fail(t('pinselblitz.connectionFailed')));
  socket.connect();
});
onBeforeUnmount(() => {
  if (joinTimeout) clearTimeout(joinTimeout);
  socket.off('roomUpdate');
  socket.off('phaseChange');
  socket.off('boardOp');
  socket.off('error');
  socket.off('connect', joinRoom);
  socket.off('disconnect');
  socket.off('connect_error');
});
</script>
<template>
  <main
    ref="phaseRegion"
    class="pinselblitz-app"
    data-testid="pinselblitz-app"
    aria-label="Pinselblitz"
    tabindex="-1"
  >
    <div
      v-if="store.errorMessage"
      class="ui-panel pinselblitz-error"
      role="alert"
      aria-live="assertive"
    >
      <span>{{ localizeError(store.errorMessage, 'pinselblitz') }}</span><button
        class="ui-btn-secondary"
        type="button"
        @click="store.clearError"
      >
        {{ t('pinselblitz.dismiss') }}
      </button>
    </div>
    <section
      v-if="joinState !== 'ready'"
      class="ui-panel"
      :role="joinState === 'error' ? 'alert' : 'status'"
      aria-live="polite"
    >
      <p>
        {{
          joinState === 'error' ? t('pinselblitz.connectionFailed') : t('pinselblitz.connecting')
        }}
      </p>
      <button v-if="joinState === 'error'" class="ui-btn-primary mt-3" type="button" @click="retry">
        {{ t('pinselblitz.reconnect') }}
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
    <ChoosingView
      v-else-if="store.phase === 'choosing' && store.room"
      :room="store.room"
      :my-id="store.playerId"
      :is-host="store.isHost"
      :deadline-at="store.deadlineAt"
      :pending="pending !== null"
      @choose="chooseWord"
      @skip="skipTurn"
    />
    <DrawView
      v-else-if="store.phase === 'drawing' && store.room && store.room.drawerId === store.playerId"
      :room="store.room"
      :board="board"
      :version="version"
      :generation="generation"
      :board-full="boardFull"
      :deadline-at="store.deadlineAt"
      :draw="drawStep"
    />
    <GuessView
      v-else-if="store.phase === 'drawing' && store.room"
      :room="store.room"
      :my-id="store.playerId"
      :is-host="store.isHost"
      :board="board"
      :version="version"
      :generation="generation"
      :deadline-at="store.deadlineAt"
      :pending="pending !== null"
      :feedback="feedback"
      @guess="submitGuess"
      @skip="skipTurn"
    />
    <RevealView
      v-else-if="store.phase === 'reveal' && store.room"
      :room="store.room"
      :my-id="store.playerId"
      :is-host="store.isHost"
      :board="board"
      :version="version"
      :generation="generation"
      :deadline-at="store.deadlineAt"
      :pending="pending !== null"
      @next="nextTurn"
    />
    <GameOver
      v-else-if="store.phase === 'ended' && store.room"
      :room="store.room"
      :my-id="store.playerId"
    />
  </main>
</template>
<style scoped>
.pinselblitz-app {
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
.pinselblitz-app > * {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.pinselblitz-app :deep(h2),
.pinselblitz-app :deep(p),
.pinselblitz-app :deep(li),
.pinselblitz-app :deep(strong) {
  overflow-wrap: anywhere;
}
/* Short labels stay whole; the name next to them wraps instead. */
.pinselblitz-app :deep(.ui-badge) {
  flex: none;
  overflow-wrap: normal;
}
.pinselblitz-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  color: var(--color-danger);
  border-color: currentColor;
}
@media (max-width: 480px) {
  .pinselblitz-app {
    padding: 4rem 0.75rem 1rem;
  }
}
</style>
