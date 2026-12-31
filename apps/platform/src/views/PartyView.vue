<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRouter } from 'vue-router';
import { isTerminalResumeError, usePartyStore } from '../stores/party';
import { usePartySocket } from '../composables/usePartySocket';
import { usePartyRequests } from '../composables/usePartyRequests';
import { clientGameRegistry, getClientGame, type PlatformGameMeta } from '../games/index';
import { getCurrentLocale, SUPPORTED_LOCALES, type SupportedLocale } from '../i18n';
import { localizeError } from '../i18n/serverError';
import { joinRoute } from '../composables/inviteLink';
import { playerCountGap } from '../composables/playerCount';
import InviteButton from '../components/InviteButton.vue';
import LanguageSwitcher from '../components/LanguageSwitcher.vue';
import RulesButton from '../components/RulesButton.vue';
import { useModalDialog } from '../composables/useModalDialog';

const props = defineProps<{ inviteCode: string }>();
const { t, te, locale } = useI18n();
const router = useRouter();
const store = usePartyStore();
const socket = usePartySocket();
const { request, isActive } = usePartyRequests(socket);

const error = ref('');
const launching = ref(false);
const publicTogglePending = ref(false);

// Content language (questions, words, topics) is shared by the whole match, so
// the host picks it. The UI language stays a per-player choice.
const contentLocaleChoice = ref<SupportedLocale | null>(null);
const contentLocale = computed<SupportedLocale>({
  get: () => {
    void locale.value; // follow the host's UI language until they pick explicitly
    return contentLocaleChoice.value ?? getCurrentLocale();
  },
  set: (value) => {
    contentLocaleChoice.value = value;
  },
});

const gameInProgress = computed(
  () => store.party?.status === 'in-match' && !!store.party?.activeMatch
);
const activeGameName = computed(() => {
  const gameId = store.party?.activeMatch?.gameId;
  return gameId ? (getClientGame(gameId)?.definition.name ?? gameId) : undefined;
});

// Tells the host why a launch would be rejected; the server stays authoritative.
const launchHint = computed(() => {
  const selected = store.party?.selectedGameId;
  const game = selected ? getClientGame(selected) : undefined;
  if (!game) return t('party.launchHintSelect');
  const connected = store.connectedMembers.length;
  const { minPlayers, maxPlayers, name } = game.definition;
  if (connected < minPlayers) {
    return t('party.launchHintPlayers', { game: name, connected, min: minPlayers });
  }
  if (connected > maxPlayers) {
    return t('party.launchHintTooMany', { game: name, connected, max: maxPlayers });
  }
  return name;
});

// Shown on the cards, so the host sees at a glance which games suit the group.
// Not while the host is alone: every card would carry the same note.
const fitNotes = computed(() => {
  const connected = store.connectedMembers.length;
  const notes: Record<string, string> = {};
  if (connected < 2) return notes;
  for (const { definition } of clientGameRegistry) {
    const gap = playerCountGap(definition, connected);
    if (gap < 0) notes[definition.id] = t('party.fitMissing', { n: -gap });
    else if (gap > 0) notes[definition.id] = t('party.fitTooMany');
  }
  return notes;
});

/* Fallback metadata for games that have not yet defined platform visuals. */
const defaultGameConfig: PlatformGameMeta = {
  icon: '🎮',
  gradFrom: '#1c1c28',
  gradTo: '#111118',
  description: '',
};

function getGameConfig(id: string): PlatformGameMeta {
  return getClientGame(id)?.platformMeta ?? defaultGameConfig;
}

function gameDescription(id: string): string {
  return te(`games.${id}.description`)
    ? t(`games.${id}.description`)
    : getGameConfig(id).description;
}

function avatarBg(name: string): string {
  // Light enough for the dark initials on top.
  const palette = ['#a78bfa', '#06b6d4', '#f97316', '#fb7185', '#22c55e', '#f59e0b', '#60a5fa'];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

function avatarInitials(name: string): string {
  return name.slice(0, 2).toUpperCase();
}

async function handleSelectGame(gameId: string) {
  if (!store.isHost || !store.playerId) return;
  const res = await request('selectGame', { playerId: store.playerId, gameId });
  if (res && !res.ok) error.value = res.error;
}

async function handleLaunch() {
  if (!store.isHost || !store.playerId || launching.value) return;
  launching.value = true;
  error.value = '';
  const res = await request('launchGame', {
    playerId: store.playerId,
    locale: contentLocale.value,
  });
  if (!res) return;
  launching.value = false;
  if (!res.ok) error.value = res.error;
}

const kickTarget = ref<{ playerId: string; name: string } | null>(null);
const kicking = ref(false);
const kickDialogRef = ref<HTMLElement | null>(null);
useModalDialog(kickDialogRef, { onEscape: () => (kickTarget.value = null) });
const canKick = computed(() => store.isHost && store.party?.status === 'lobby');

async function handleKick() {
  if (!kickTarget.value || kicking.value) return;
  kicking.value = true;
  error.value = '';
  const res = await request('kickMember', { targetPlayerId: kickTarget.value.playerId });
  if (!res) return;
  kicking.value = false;
  kickTarget.value = null;
  if (!res.ok) error.value = res.error;
}

async function handleEndGame() {
  if (!store.isHost || !store.playerId) return;
  const res = await request('returnToLobby', { playerId: store.playerId });
  if (res && !res.ok) error.value = res.error;
}

// Host opt-in to list this lobby publicly. No optimistic local mutation: we
// wait for the resulting `partyUpdate` to update `store.party.isPublic`.
async function handlePublicToggle(event: Event) {
  if (!store.isHost || !store.playerId || publicTogglePending.value) return;
  const target = event.target as HTMLInputElement;
  const isPublic = target.checked;
  publicTogglePending.value = true;
  error.value = '';
  const res = await request('setPartyPublic', { playerId: store.playerId, isPublic });
  if (!res) return;
  publicTogglePending.value = false;
  // Reconcile even on timeout: the server may have applied the mutation.
  target.checked = !!store.party?.isPublic;
  if (!res.ok) error.value = res.error;
}

function handleLeave() {
  // A failed initial resume may not have populated playerId. The player
  // must still be able to exit the error state and return home.
  if (store.playerId) socket.emit('leaveParty', { playerId: store.playerId });
  store.clearSession();
  router.push('/');
}

function handlePartyUpdate(view: Parameters<typeof store.applyPartyUpdate>[0]) {
  // resumeParty broadcasts before acknowledging. On a fresh page, wait for
  // the ACK to restore credentials before navigating and disposing this scope.
  if (!store.playerId) return;
  const wasInMatch = store.party?.status === 'in-match';
  store.applyPartyUpdate(view);

  // Auto-navigate only on fresh launch (lobby/launching → in-match).
  // If the player was already in-match (voluntarily left the game view),
  // don't force them back — they can rejoin via the banner.
  if (!wasInMatch && view.status === 'in-match' && view.activeMatch) {
    router.push(`/party/${props.inviteCode}/game/${view.activeMatch.gameId}`);
  }

  // Players in lobby view won't navigate through GameView, so we ACK here
  // to let the server finalize the lobby transition without waiting 10 s.
  if (view.status === 'returning' && store.playerId) {
    socket.emit('ackReturnedToLobby', { playerId: store.playerId });
  }
}

function handlePartyKicked(): void {
  // This view is about to unmount, so the home screen has to explain why.
  store.endSession('removed');
  router.push('/');
}

// Hoisted so it can be registered for reconnects as well as initial mount.
// Reads the session fresh each time — safe to call repeatedly.
async function doResume() {
  const session = store.loadSession();
  if (!session || session.inviteCode !== props.inviteCode) {
    // Opened from an invite link. Replace, so Back does not bounce here again.
    await router.replace(joinRoute(props.inviteCode));
    return;
  }
  const res = await request('resumeParty', {
    inviteCode: session.inviteCode,
    playerId: session.playerId,
    resumeToken: session.resumeToken,
  });
  if (!res) return;
  if (!res.ok) {
    if (isTerminalResumeError(res.error)) {
      store.endSession();
      await router.push('/');
    } else {
      error.value = res.error;
    }
    return;
  }
  store.setSession(session);
  handlePartyUpdate(res.partyView);
}

onMounted(async () => {
  socket.on('partyUpdate', handlePartyUpdate);
  socket.on('partyKicked', handlePartyKicked);
  if (!socket.connected || store.party?.inviteCode !== props.inviteCode) {
    await doResume();
  }
  // All hooks were registered synchronously in setup; never attach socket
  // listeners after a disposed view's asynchronous initial resume.
  if (isActive()) socket.on('connect', doResume);
});

onBeforeUnmount(() => {
  socket.off('partyUpdate', handlePartyUpdate);
  socket.off('partyKicked', handlePartyKicked);
  socket.off('connect', doResume);
});
</script>

<template>
  <div class="min-h-dvh">
    <!-- Header -->
    <header class="ui-shell-header">
      <div class="party-code-block">
        <span class="party-code-eyebrow">{{ t('party.code') }}</span>
        <span class="party-code-value">{{ store.party?.inviteCode ?? inviteCode }}</span>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <span class="party-player-count">
          {{ store.connectedMembers.length }}
          <span class="party-player-count-label"> {{ t('common.online') }}</span>
        </span>
        <LanguageSwitcher />
        <button class="ui-btn-ghost party-leave-btn" @click="handleLeave">
          {{ t('party.leave') }}
        </button>
      </div>
    </header>

    <main class="mx-auto flex max-w-5xl flex-col gap-8 p-4 pt-6">
      <!-- Rejoin banner when a game is running -->
      <section v-if="gameInProgress" class="party-game-banner">
        <div class="party-game-banner-content">
          <div>
            <p class="party-game-banner-label">{{ t('party.gameInProgress') }}</p>
            <p class="party-game-banner-title">{{ activeGameName }}</p>
          </div>
          <div class="flex flex-col gap-2 items-end">
            <button
              class="ui-btn-primary"
              @click="
                router.push(`/party/${props.inviteCode}/game/${store.party!.activeMatch!.gameId}`)
              "
            >
              {{ t('party.rejoin') }}
            </button>
            <button v-if="store.isHost" class="ui-btn-danger party-end-btn" @click="handleEndGame">
              {{ t('party.endGame') }}
            </button>
          </div>
        </div>
      </section>

      <!-- Players section -->
      <section>
        <h2 class="ui-section-label">
          {{ t('party.players', { count: store.connectedMembers.length }) }}
        </h2>
        <ul class="flex flex-col gap-1.5">
          <li
            v-for="member in store.party?.members ?? []"
            :key="member.playerId"
            class="ui-player-item"
            :class="{ 'party-member-away': !member.connected }"
          >
            <div
              class="ui-avatar"
              :style="{
                background: member.connected ? avatarBg(member.name) : 'var(--color-elevated)',
                color: member.connected ? 'var(--color-canvas)' : 'var(--color-muted)',
              }"
            >
              {{ avatarInitials(member.name) }}
            </div>
            <span class="flex-1 font-semibold text-sm">{{ member.name }}</span>
            <span
              v-if="member.playerId === store.party?.hostPlayerId"
              class="ui-badge bg-accent text-canvas"
              >{{ t('party.host') }}</span
            >
            <span v-if="!member.connected" class="party-away-badge">{{ t('party.away') }}</span>
            <span v-else class="party-online-dot" />
            <button
              v-if="canKick && member.playerId !== store.playerId"
              class="party-kick-btn"
              type="button"
              :aria-label="t('party.kickPlayer', { name: member.name })"
              data-testid="party-kick"
              @click="kickTarget = { playerId: member.playerId, name: member.name }"
            >
              {{ t('party.kick') }}
            </button>
          </li>
        </ul>
        <!-- Joining is only possible between matches. -->
        <InviteButton
          v-if="!gameInProgress"
          class="mt-3"
          :invite-code="store.party?.inviteCode ?? inviteCode"
        />
      </section>

      <!-- Game selection (host) -->
      <section v-if="store.isHost && !gameInProgress">
        <h2 class="ui-section-label">{{ t('party.selectGame') }}</h2>
        <div class="party-game-grid">
          <button
            v-for="game in clientGameRegistry"
            :key="game.definition.id"
            class="ui-game-card"
            :aria-pressed="store.party?.selectedGameId === game.definition.id"
            :class="
              store.party?.selectedGameId === game.definition.id ? 'ui-game-card-selected' : ''
            "
            @click="handleSelectGame(game.definition.id)"
          >
            <div
              class="ui-game-card-banner"
              :class="{ 'game-card-banner-unfit': fitNotes[game.definition.id] }"
              :style="{
                background: `linear-gradient(135deg, ${getGameConfig(game.definition.id).gradFrom} 0%, ${getGameConfig(game.definition.id).gradTo} 100%)`,
              }"
            >
              <span class="relative z-10">{{ getGameConfig(game.definition.id).icon }}</span>
            </div>
            <div class="ui-game-card-body">
              <p class="game-card-name">{{ game.definition.name }}</p>
              <p class="game-card-meta">
                {{
                  t('common.playersRange', {
                    min: game.definition.minPlayers,
                    max: game.definition.maxPlayers,
                  })
                }}
              </p>
              <p v-if="fitNotes[game.definition.id]" class="game-card-fit">
                {{ fitNotes[game.definition.id] }}
              </p>
              <p v-if="gameDescription(game.definition.id)" class="game-card-desc">
                {{ gameDescription(game.definition.id) }}
              </p>
            </div>
          </button>
        </div>
      </section>

      <!-- Game selected view (non-host) -->
      <section v-else-if="!gameInProgress && store.party?.selectedGameId" class="party-waiting">
        <p class="party-waiting-game">
          {{
            clientGameRegistry.find((g) => g.definition.id === store.party?.selectedGameId)
              ?.definition.name
          }}
        </p>
        <p class="party-waiting-label">{{ t('party.waitingForHost') }}</p>
        <RulesButton :game-id="store.party.selectedGameId" class="ui-btn-secondary mt-4" />
      </section>

      <Transition name="fade">
        <p v-if="error" class="party-error" role="alert" aria-live="polite">
          {{ localizeError(error) }}
        </p>
      </Transition>

      <!-- Host public-listing toggle -->
      <label v-if="store.isHost && !gameInProgress" class="party-public-toggle">
        <span class="party-public-toggle-row">
          <input
            type="checkbox"
            :checked="!!store.party?.isPublic"
            :disabled="publicTogglePending"
            data-testid="party-public-toggle"
            @change="handlePublicToggle"
          />
          <span>{{ t('party.listPublicly') }}</span>
        </span>
        <span class="party-public-toggle-hint">{{ t('party.listPubliclyHint') }}</span>
      </label>

      <!-- Content language (host) -->
      <label v-if="store.isHost && !gameInProgress" class="party-content-locale">
        <span class="party-content-locale-label">{{ t('party.contentLanguage') }}</span>
        <select
          v-model="contentLocale"
          class="ui-input party-content-locale-select"
          data-testid="party-content-locale"
        >
          <option v-for="code in SUPPORTED_LOCALES" :key="code" :value="code">
            {{ t(code === 'en' ? 'language.english' : 'language.german') }}
          </option>
        </select>
        <span class="party-public-toggle-hint">{{ t('party.contentLanguageHint') }}</span>
      </label>

      <!-- Launch button (host) -->
      <div v-if="store.isHost && !gameInProgress" class="party-launch-bar">
        <div class="party-launch-info">
          <p class="party-launch-hint" aria-live="polite">{{ launchHint }}</p>
          <RulesButton
            v-if="store.party?.selectedGameId"
            :game-id="store.party.selectedGameId"
            variant="link"
          />
        </div>
        <button
          class="ui-btn-primary party-launch-btn"
          :disabled="!store.party?.selectedGameId || store.party.status !== 'lobby' || launching"
          @click="handleLaunch"
        >
          <span v-if="launching" class="party-launching-dot" />
          {{ launching ? t('party.launching') : t('party.launch') }}
        </button>
      </div>
    </main>

    <Transition name="fade">
      <div v-if="kickTarget" class="ui-overlay">
        <div
          ref="kickDialogRef"
          class="ui-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="party-kick-title"
          aria-describedby="party-kick-desc"
        >
          <h2 id="party-kick-title" class="party-kick-title">
            {{ t('party.kickTitle', { name: kickTarget.name }) }}
          </h2>
          <p id="party-kick-desc" class="party-kick-desc">{{ t('party.kickDescription') }}</p>
          <div class="flex flex-col gap-3">
            <button
              class="ui-btn-danger"
              type="button"
              :disabled="kicking"
              data-testid="party-kick-confirm"
              @click="handleKick"
            >
              {{ t('party.kickConfirm') }}
            </button>
            <button
              class="ui-btn-secondary"
              type="button"
              data-autofocus
              @click="kickTarget = null"
            >
              {{ t('party.cancel') }}
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
/* ── Game selection ── */
.party-game-grid {
  display: grid;
  gap: 0.75rem;
  /* Two columns on phones; one when a large font would leave too little room for the names. */
  grid-template-columns: repeat(auto-fill, minmax(min(100%, max(7rem, calc(50% - 0.75rem))), 1fr));
}

@media (min-width: 40rem) {
  .party-game-grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* Buttons centre their content, which would shift the banners in rows of uneven cards. */
.party-game-grid > .ui-game-card {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

/* ── Header ── */
.party-code-block {
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.party-code-eyebrow {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.58rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.14em;
  color: var(--color-muted-foreground);
}

.party-code-value {
  font-family: 'JetBrains Mono', monospace;
  font-size: 1.25rem;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: var(--color-accent);
  text-shadow: 0 0 12px rgba(249, 115, 22, 0.35);
}

.party-player-count {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.8rem;
  font-weight: 600;
  color: var(--color-foreground);
}

.party-player-count-label {
  font-weight: 400;
  color: var(--color-muted-foreground);
}

.party-leave-btn {
  font-size: 0.875rem;
  padding: 0.4rem 1rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
}

/* Phones: the player list right below shows the same count. */
@media (max-width: 479px) {
  .party-player-count {
    display: none;
  }
}

/* ── In-progress banner ── */
.party-game-banner {
  border-radius: var(--radius-lg);
  background: var(--color-panel);
  border: 1px solid rgba(249, 115, 22, 0.3);
  box-shadow: 0 0 24px rgba(249, 115, 22, 0.08);
  overflow: hidden;
  position: relative;
}

.party-game-banner::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 2px;
  background: linear-gradient(90deg, transparent, var(--color-accent), transparent);
}

.party-game-banner-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 1.25rem 1.5rem;
  gap: 1rem;
}

.party-game-banner-label {
  font-size: 0.75rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--color-accent);
  margin-bottom: 0.25rem;
}

.party-game-banner-title {
  font-size: 1.25rem;
  font-weight: 700;
  color: var(--color-foreground);
}

.party-end-btn {
  font-size: 0.8rem;
  padding: 0.4rem 0.875rem;
}

/* ── Player items ── */
.party-member-away {
  opacity: 0.45;
}

.party-away-badge {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.6rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--color-muted-foreground);
}

.party-online-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--color-success);
  box-shadow: 0 0 6px rgba(34, 197, 94, 0.5);
  flex-shrink: 0;
}

.party-kick-btn {
  flex: none;
  min-height: 2.75rem;
  margin: -0.5rem -0.5rem -0.5rem 0;
  padding: 0 0.625rem;
  border: 0;
  border-radius: var(--radius-md);
  background: none;
  color: var(--color-muted-foreground);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}

.party-kick-btn:hover {
  color: var(--color-danger);
}

.party-kick-title {
  margin-bottom: 0.5rem;
  font-size: 1.25rem;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.party-kick-desc {
  margin-bottom: 1.5rem;
  color: var(--color-muted-foreground);
  font-size: 0.875rem;
  line-height: 1.5;
}

/* ── Game cards ── */
.game-card-name {
  font-size: 0.9375rem;
  font-weight: 700;
  color: var(--color-foreground);
  margin-bottom: 0.15rem;
}

.game-card-meta {
  font-family: 'JetBrains Mono', monospace;
  font-size: 0.65rem;
  font-weight: 500;
  color: var(--color-muted-foreground);
  margin-bottom: 0.375rem;
}

.game-card-banner-unfit {
  opacity: 0.45;
}

.game-card-fit {
  margin-bottom: 0.375rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-warning);
}

.game-card-desc {
  font-size: 0.75rem;
  color: var(--color-muted);
  line-height: 1.35;
}

/* ── Waiting section ── */
.party-waiting {
  text-align: center;
  padding: 1.5rem;
  background: var(--color-panel);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.party-waiting-game {
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--color-foreground);
  margin-bottom: 0.375rem;
}

.party-waiting-label {
  font-size: 0.875rem;
  color: var(--color-muted-foreground);
}

/* ── Error ── */
.party-error {
  font-size: 0.875rem;
  color: var(--color-danger);
  background: var(--color-danger-muted);
  border: 1px solid rgba(239, 68, 68, 0.2);
  border-radius: var(--radius-md);
  padding: 0.5rem 0.75rem;
}

/* ── Public listing toggle ── */
.party-public-toggle {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem 0.875rem;
  background: var(--color-panel);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: pointer;
  user-select: none;
}

.party-public-toggle input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--color-accent);
  cursor: pointer;
}

.party-public-toggle-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--color-foreground);
}

.party-public-toggle-hint {
  font-size: 0.72rem;
  color: var(--color-muted-foreground);
  line-height: 1.4;
}

/* ── Launch button ── */
.party-content-locale {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
}

.party-content-locale-label {
  font-size: 0.85rem;
  font-weight: 600;
}

.party-content-locale-select {
  max-width: 14rem;
}

/* Stays reachable: without it the host would otherwise scroll past all of them. */
.party-launch-bar {
  position: sticky;
  bottom: 0;
  z-index: 20; /* above the z-10 icons of the game cards */
  margin: 0 -1rem;
  padding: 0.625rem 1rem max(0.75rem, env(safe-area-inset-bottom));
  background: var(--color-canvas);
  border-top: 1px solid var(--color-border);
}

.party-launch-info {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 0 0.5rem;
  min-height: 2.25rem;
}

.party-launch-hint {
  font-size: 0.8rem;
  text-align: center;
  color: var(--color-muted);
}

.party-launch-btn {
  width: 100%;
  font-size: 1.0625rem;
  padding: 0.9375rem 1.5rem;
  letter-spacing: 0.01em;
}

.party-launching-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: currentColor;
  animation: pulse 1s ease-in-out infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 0.3;
    transform: scale(0.8);
  }
  50% {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
