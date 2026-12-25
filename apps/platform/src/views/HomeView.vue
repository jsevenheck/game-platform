<script setup lang="ts">
import { computed, nextTick, onMounted, onBeforeUnmount, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';
import { useRoute, useRouter } from 'vue-router';
import { usePartyStore } from '../stores/party';
import { usePartySocket } from '../composables/usePartySocket';
import { useHomeTabs, HOME_TABS } from '../composables/useHomeTabs';
import { useHomePartyActions } from '../composables/useHomePartyActions';
import { normalizeInviteCode } from '../composables/inviteLink';
import { getClientGame } from '../games';
import HomeTabBar from '../components/home/HomeTabBar.vue';
import BrowseTabPanel from '../components/home/BrowseTabPanel.vue';
import HostTabPanel from '../components/home/HostTabPanel.vue';
import JoinTabPanel from '../components/home/JoinTabPanel.vue';
import LanguageSwitcher from '../components/LanguageSwitcher.vue';

const { t } = useI18n();
const store = usePartyStore();
const socket = usePartySocket();
const { activeTab, setTab } = useHomeTabs();
const actions = useHomePartyActions();
const route = useRoute();
const router = useRouter();

// Arrived through an invite link: only the name is missing.
const invitedCode = normalizeInviteCode(route.query.code);
if (invitedCode) actions.inviteCode.value = invitedCode;

const CTA_KEY = 'home.ctaDismissed';
const ctaDismissed = ref(readCtaDismissed());

function readCtaDismissed(): boolean {
  try {
    return sessionStorage.getItem(CTA_KEY) === '1';
  } catch {
    return false;
  }
}

watch(ctaDismissed, (v) => {
  try {
    if (v) sessionStorage.setItem(CTA_KEY, '1');
    else sessionStorage.removeItem(CTA_KEY);
  } catch {
    /* ignore */
  }
});

const selectedGameName = computed(() =>
  actions.selectedGameId.value
    ? (getClientGame(actions.selectedGameId.value)?.definition.name ?? null)
    : null
);

function handleSelectGame(gameId: string): void {
  actions.selectedGameId.value = gameId;
  setTab('host');
}

function handleClearSelectedGame(): void {
  actions.selectedGameId.value = null;
}

async function handleJoinRoom(payload: { inviteCode: string }): Promise<void> {
  actions.inviteCode.value = payload.inviteCode;
  actions.clearError();
  setTab('join');
  await nextTick();
  const selector = actions.playerName.value.trim() ? '#code' : '#name';
  document.querySelector<HTMLInputElement>(selector)?.focus();
}

onMounted(() => {
  if (route.query.code !== undefined) {
    // Consume the code, so a reload does not overwrite one typed in later.
    const query = { ...route.query };
    delete query.code;
    void router.replace({ query });
    if (invitedCode && !actions.playerName.value.trim()) {
      document.querySelector<HTMLInputElement>('#name')?.focus();
    }
  }

  socket.on('partyUpdate', store.applyPartyUpdate);
  socket.on('connect', actions.tryResume);

  if (socket.connected) {
    actions.tryResume();
  } else {
    socket.connect();
  }
});

onBeforeUnmount(() => {
  socket.off('partyUpdate', store.applyPartyUpdate);
  socket.off('connect', actions.tryResume);
});
</script>

<template>
  <main class="home-root">
    <div class="home-card" :class="activeTab === 'browse' ? 'home-card-wide' : 'home-card-compact'">
      <div class="home-language" :class="{ 'home-language-inline': activeTab !== 'browse' }">
        <LanguageSwitcher />
      </div>

      <!-- Top accent line -->
      <div class="home-top-line" />

      <!-- Card suit corner marks -->
      <span class="home-corner-suit home-corner-suit-left" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="currentColor">
          <path
            d="M7.184 11.246A3.5 3.5 0 0 1 1 9c0-1.602 1.14-2.633 2.66-4.008C4.986 3.792 6.602 2.33 8 0c1.398 2.33 3.014 3.792 4.34 4.992C13.86 6.367 15 7.398 15 9a3.5 3.5 0 0 1-6.184 2.246a20 20 0 0 0 1.582 2.907c.231.35-.02.847-.438.847H6.04c-.419 0-.67-.497-.438-.847a20 20 0 0 0 1.582-2.907"
          />
        </svg>
      </span>
      <span class="home-corner-suit home-corner-suit-right" aria-hidden="true">
        <svg viewBox="0 0 16 16" fill="currentColor">
          <path
            d="M11.5 12.5a3.5 3.5 0 0 1-2.684-1.254 20 20 0 0 0 1.582 2.907c.231.35-.02.847-.438.847H6.04c-.419 0-.67-.497-.438-.847a20 20 0 0 0 1.582-2.907 3.5 3.5 0 1 1-2.538-5.743 3.5 3.5 0 1 1 6.708 0A3.5 3.5 0 1 1 11.5 12.5"
          />
        </svg>
      </span>

      <!-- Hero -->
      <div class="home-hero">
        <h1 class="home-title">{{ t('home.title') }}</h1>
        <p class="home-sub">{{ t('home.subtitle') }}</p>
      </div>

      <div
        v-if="store.sessionNotice"
        class="home-session-notice"
        role="status"
        data-testid="session-ended-notice"
      >
        <p>{{ store.sessionNotice === 'removed' ? t('party.removed') : t('session.ended') }}</p>
        <button
          type="button"
          class="ui-btn-ghost home-session-notice-dismiss"
          :aria-label="t('common.dismiss')"
          @click="store.sessionNotice = null"
        >
          ×
        </button>
      </div>

      <!-- Tab bar -->
      <HomeTabBar :model-value="activeTab" :tabs="HOME_TABS" @update:model-value="setTab" />

      <!-- Panels -->
      <Transition name="fade" mode="out-in">
        <div
          v-if="activeTab === 'browse'"
          id="home-panel-browse"
          key="browse"
          role="tabpanel"
          aria-labelledby="home-tab-browse"
          data-testid="home-panel-browse"
        >
          <BrowseTabPanel
            :cta-dismissed="ctaDismissed"
            @select-game="handleSelectGame"
            @join-room="handleJoinRoom"
            @host-requested="setTab('host')"
            @dismiss-cta="ctaDismissed = true"
          />
        </div>

        <div
          v-else-if="activeTab === 'host'"
          id="home-panel-host"
          key="host"
          role="tabpanel"
          aria-labelledby="home-tab-host"
          data-testid="home-panel-host"
        >
          <HostTabPanel
            :player-name="actions.playerName.value"
            :error="actions.error.value"
            :submitting="actions.submitting.value"
            :selected-game-name="selectedGameName"
            @update:player-name="actions.playerName.value = $event"
            @submit="actions.handleCreate()"
            @clear-selected-game="handleClearSelectedGame"
          />
        </div>

        <div
          v-else
          id="home-panel-join"
          key="join"
          role="tabpanel"
          aria-labelledby="home-tab-join"
          data-testid="home-panel-join"
        >
          <JoinTabPanel
            :player-name="actions.playerName.value"
            :invite-code="actions.inviteCode.value"
            :error="actions.error.value"
            :submitting="actions.submitting.value"
            @update:player-name="actions.playerName.value = $event"
            @update:invite-code="actions.inviteCode.value = $event"
            @submit="actions.handleJoin()"
          />
        </div>
      </Transition>
    </div>
  </main>
</template>

<style scoped>
.home-session-notice {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.25rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-warning);
  border-radius: var(--radius-lg);
  background: var(--color-warning-muted);
  color: var(--color-foreground);
  font-size: 0.875rem;
  line-height: 1.5;
}

.home-session-notice-dismiss {
  flex-shrink: 0;
  min-width: 2.75rem;
  min-height: 2.75rem;
}

.home-root {
  min-height: 100dvh;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: clamp(min(1.25rem, 20px), 4vw, 3rem);
}

.home-card {
  width: min(100%, 1040px);
  background: var(--color-panel);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-xl);
  padding: clamp(min(1.25rem, 20px), 3vw, 2.25rem);
  box-shadow:
    0 24px 64px rgba(0, 0, 0, 0.65),
    0 0 0 1px rgba(255, 255, 255, 0.03) inset;
  position: relative;
  overflow: hidden;
}

.home-card-compact {
  max-width: 440px;
}

.home-card-wide {
  max-width: 1040px;
}

.home-top-line {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 1px;
  background: linear-gradient(90deg, transparent, rgba(249, 115, 22, 0.4), transparent);
}

.home-corner-suit {
  position: absolute;
  top: 1.1rem;
  width: 22px;
  height: 22px;
  color: var(--color-muted-foreground);
  opacity: 0.4;
  pointer-events: none;
}

.home-corner-suit svg {
  width: 100%;
  height: 100%;
  display: block;
}

.home-corner-suit-left {
  left: 1.1rem;
}

.home-corner-suit-right {
  right: 1.1rem;
}

.home-language {
  position: absolute;
  top: 0.9rem;
  right: 3.1rem;
  z-index: 1;
}

/* On phones and in the narrow Host/Join card the absolutely placed switcher would
   sit on top of the title; put it in the flow above the hero instead. */
.home-language-inline {
  position: static;
  display: flex;
  justify-content: center;
  margin-bottom: 0.75rem;
}

@media (max-width: 640px), (pointer: coarse) {
  .home-language {
    position: static;
    display: flex;
    justify-content: center;
    margin-bottom: 0.75rem;
  }
}

.home-hero {
  text-align: center;
  margin-bottom: 1.25rem;
}

.home-title {
  /* The one-word German title must fit a 320px screen. */
  font-size: min(5.9vw, 1.625rem);
  font-weight: 800;
  letter-spacing: -0.02em;
  color: var(--color-foreground);
  margin-bottom: 0.25rem;
  line-height: 1.2;
}

.home-sub {
  font-size: 0.875rem;
  color: var(--color-muted-foreground);
  font-weight: 400;
}
</style>
