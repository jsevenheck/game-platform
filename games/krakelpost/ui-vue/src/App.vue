<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { localizeError } from '@platform/i18n/serverError';
import type { RoomView, Settings, SheetView, Stroke } from '@shared/types';
import type { ActionResult } from '@shared/events';
import './i18n';
import { useGameStore } from './stores/game';
import { useSocket } from './composables/useSocket';
import Lobby from './components/Lobby.vue';
import TextTaskView from './components/TextTaskView.vue';
import DrawTaskView from './components/DrawTaskView.vue';
import WaitingView from './components/WaitingView.vue';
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
    wsNamespace: '/g/krakelpost',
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
const pending = ref<'start' | 'settings' | 'sheet' | 'reveal' | 'chain' | null>(null);
const phaseRegion = ref<HTMLElement | null>(null);
/** The chain opened on the final screen. */
const openChain = ref<{ index: number; sheets: SheetView[] } | null>(null);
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
    if (attempt === joinAttempt) fail(t('krakelpost.joinTimeout'));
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
  run: (done: (response: ActionResult) => void) => void,
  onError: (message: string) => void = store.setError
) {
  if (pending.value) return;
  pending.value = name;
  store.clearError();
  run((response) => {
    pending.value = null;
    if (response.ok) store.clearError();
    else onError(response.error);
  });
}
function startGame() {
  action('start', (done) => socket.emit('startGame', { roomCode: store.roomCode }, done));
}
function updateSettings(settings: Settings) {
  action('settings', (done) =>
    socket.emit('updateSettings', { roomCode: store.roomCode, ...settings }, done)
  );
}
/**
 * `automatic` marks sheets handed in because the time ran out. The step can be
 * over by the time they arrive; that is nothing the player could act on.
 */
function submitText(text: string, automatic: boolean) {
  const step = store.room?.step ?? 0;
  action(
    'sheet',
    (done) => socket.emit('submitText', { roomCode: store.roomCode, step, text }, done),
    automatic ? () => {} : undefined
  );
}
function submitDrawing(strokes: Stroke[], automatic: boolean) {
  const step = store.room?.step ?? 0;
  action(
    'sheet',
    (done) => socket.emit('submitDrawing', { roomCode: store.roomCode, step, strokes }, done),
    automatic ? () => {} : undefined
  );
}
function revealNext() {
  const reveal = store.room?.reveal;
  if (!reveal) return;
  const { chainIndex, sheets } = reveal;
  action('reveal', (done) =>
    socket.emit('revealNext', { roomCode: store.roomCode, chainIndex, shown: sheets.length }, done)
  );
}
function browseChain(chainIndex: number) {
  action('chain', (done) =>
    socket.emit('getChain', { roomCode: store.roomCode, chainIndex }, (response) => {
      if (response.ok) openChain.value = { index: chainIndex, sheets: response.sheets };
      done(response);
    })
  );
}
function retry() {
  store.clearError();
  joinRoom();
}

const view = computed(() => {
  if (store.phase !== 'playing') return store.phase;
  const kind = store.room?.task?.kind;
  if (!kind) return 'waiting';
  return kind === 'draw' ? 'draw' : 'text';
});
const draftId = computed(() => `${props.sessionId}:${store.room?.step ?? 0}`);
const focusKey = computed(
  () =>
    `${joinState.value}:${view.value}:${store.room?.step ?? 0}:${store.room?.reveal?.chainIndex ?? 0}`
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
  socket.on('connect_error', () => fail(t('krakelpost.connectionFailed')));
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
    class="krakelpost-app"
    data-testid="krakelpost-app"
    aria-label="Krakelpost"
    tabindex="-1"
  >
    <div
      v-if="store.errorMessage"
      class="ui-panel krakelpost-error"
      role="alert"
      aria-live="assertive"
    >
      <span>{{ localizeError(store.errorMessage, 'krakelpost') }}</span><button
        class="ui-btn-secondary"
        type="button"
        @click="store.clearError"
      >
        {{ t('krakelpost.dismiss') }}
      </button>
    </div>
    <section
      v-if="joinState !== 'ready'"
      class="ui-panel"
      :role="joinState === 'error' ? 'alert' : 'status'"
      aria-live="polite"
    >
      <p>
        {{ joinState === 'error' ? t('krakelpost.connectionFailed') : t('krakelpost.connecting') }}
      </p>
      <button v-if="joinState === 'error'" class="ui-btn-primary mt-3" type="button" @click="retry">
        {{ t('krakelpost.reconnect') }}
      </button>
    </section>
    <Lobby
      v-else-if="view === 'lobby'"
      :players="store.room?.players ?? []"
      :is-host="store.isHost"
      :can-start="store.canStart"
      :pending="pending === 'start'"
      :settings-pending="pending === 'settings'"
      :settings="store.room!.settings"
      @start="startGame"
      @update-settings="updateSettings"
    />
    <TextTaskView
      v-else-if="view === 'text' && store.room"
      :key="`text-${store.room.step}`"
      :room="store.room"
      :deadline-at="store.deadlineAt"
      :draft-id="draftId"
      :pending="pending === 'sheet'"
      @submit="submitText"
    />
    <DrawTaskView
      v-else-if="view === 'draw' && store.room"
      :key="`draw-${store.room.step}`"
      :room="store.room"
      :deadline-at="store.deadlineAt"
      :draft-id="draftId"
      :pending="pending === 'sheet'"
      @submit="submitDrawing"
    />
    <WaitingView
      v-else-if="view === 'waiting' && store.room"
      :room="store.room"
      :deadline-at="store.deadlineAt"
    />
    <RevealView
      v-else-if="view === 'reveal' && store.room?.reveal"
      :key="store.room.reveal.chainIndex"
      :reveal="store.room.reveal"
      :owners="store.room.chainOwners"
      :is-host="store.isHost"
      :pending="pending === 'reveal'"
      @next="revealNext"
    />
    <GameOver
      v-else-if="view === 'ended' && store.room"
      :owners="store.room.chainOwners"
      :open-chain="openChain"
      :pending="pending === 'chain'"
      @browse="browseChain"
    />
  </main>
</template>
<style scoped>
.krakelpost-app {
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
.krakelpost-app > * {
  width: 100%;
  min-width: 0;
  max-width: 100%;
  box-sizing: border-box;
}
.krakelpost-app :deep(h2),
.krakelpost-app :deep(p),
.krakelpost-app :deep(li),
.krakelpost-app :deep(strong),
.krakelpost-app :deep(button) {
  max-width: 100%;
  overflow-wrap: anywhere;
}
/* Short labels stay whole; the name next to them wraps instead. */
.krakelpost-app :deep(.ui-badge) {
  flex: none;
  overflow-wrap: normal;
}
.krakelpost-error {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  color: var(--color-danger);
  border-color: currentColor;
}
@media (max-width: 480px) {
  .krakelpost-app {
    padding: 4rem 0.75rem 1rem;
  }
}
</style>
