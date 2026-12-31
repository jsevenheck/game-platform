<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import SkipIdleTurn from '@platform/components/SkipIdleTurn.vue';
import { useGameStore } from '../stores/game';
import PlayerBoard from './PlayerBoard.vue';
import HitStayControls from './HitStayControls.vue';
import ActionTargetPicker from './ActionTargetPicker.vue';
import CardDrawToast from './CardDrawToast.vue';
import ActionAnnouncement from './ActionAnnouncement.vue';

defineProps<{ skipPending?: boolean }>();
const emit = defineEmits<{
  hit: [];
  stay: [];
  'choose-target': [targetPlayerId: string];
  skip: [turnKey: string];
}>();

const { t } = useI18n();
const store = useGameStore();

const round = computed(() => store.currentRound);

const playerMap = computed(() => {
  const map: Record<string, import('@shared/types').PlayerView> = {};
  for (const p of store.room?.players ?? []) {
    map[p.id] = p;
  }
  return map;
});

const showHitStay = computed(
  () =>
    round.value?.phase === 'playing' &&
    store.isMyTurn &&
    !store.hasPendingActionToResolve &&
    round.value?.pendingAction === null &&
    store.myRoundPlayer?.status === 'active' &&
    (store.myRoundPlayer?.flipThreeRemaining ?? 0) === 0
);

const canStay = computed(() => {
  const rp = store.myRoundPlayer;
  if (!rp) return false;
  // Must hit with 0 cards — a completely empty hand cannot stay
  return rp.numberCards.length > 0 || rp.modifierAdds.length > 0 || rp.hasX2;
});

const showFlipThreePrompt = computed(
  () =>
    round.value?.phase === 'playing' &&
    store.isMyTurn &&
    !store.hasPendingActionToResolve &&
    (store.myRoundPlayer?.flipThreeRemaining ?? 0) > 0
);

/** Whom the round waits for, unless it is you. */
const awaitedNames = computed(() => {
  const id = round.value?.pendingAction?.drawerId ?? round.value?.currentTurnPlayerId;
  const name = id && id !== store.playerId ? playerMap.value[id]?.name : undefined;
  return name ? [name] : [];
});

const currentTurnPlayerName = computed(() => {
  const id = round.value?.currentTurnPlayerId;
  if (!id) return null;
  return playerMap.value[id]?.name ?? null;
});
</script>

<template>
  <div class="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-4 p-[min(1rem,16px)] sm:pt-14">
    <!-- Header bar -->
    <div class="flex flex-wrap items-center justify-between gap-x-3">
      <h1 class="text-xl font-bold text-flip7">Flip 7</h1>
      <div class="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
        <span>🃏 {{ t('flip7.table.deck', { count: round?.deckSize ?? 0 }) }}</span>
        <span>🗑️ {{ t('flip7.table.discard', { count: round?.discardSize ?? 0 }) }}</span>
        <span>🎯 {{ t('flip7.table.target', { score: store.room?.targetScore }) }}</span>
      </div>
    </div>

    <!-- Turn indicator -->
    <div
      v-if="round && !round.roundEndReason"
      class="rounded-md px-3 py-2 text-center text-sm"
      :class="
        store.isMyTurn
          ? 'bg-flip7-muted text-flip7 font-semibold'
          : 'bg-elevated text-muted-foreground'
      "
    >
      <template v-if="store.isMyTurn">{{ t('flip7.table.yourTurn') }}</template>
      <template v-else>{{ t('flip7.table.turnOf', { name: currentTurnPlayerName }) }}</template>
    </div>

    <!-- Player boards grid -->
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <PlayerBoard
        v-for="rp in round?.players"
        :key="rp.playerId"
        :round-player="rp"
        :player="
          playerMap[rp.playerId] ?? {
            id: rp.playerId,
            name: rp.playerId,
            totalScore: 0,
            connected: false,
            isHost: false,
          }
        "
        :is-current-turn="round?.currentTurnPlayerId === rp.playerId"
        :is-me="rp.playerId === store.playerId"
      />
    </div>

    <!-- Running scores -->
    <div class="ui-panel">
      <p class="ui-section-label mb-2">{{ t('flip7.table.scores') }}</p>
      <div class="flex flex-wrap gap-4">
        <div
          v-for="player in store.room?.players"
          :key="player.id"
          class="flex max-w-full items-center gap-2 text-sm"
        >
          <span class="min-w-0 text-muted-foreground wrap-anywhere">{{ player.name }}</span>
          <span class="font-bold text-foreground">{{ player.totalScore }}</span>
        </div>
      </div>
    </div>

    <!-- Hit / Stay controls (your turn, normal) -->
    <div v-if="showHitStay" class="mt-auto pt-4">
      <HitStayControls :can-stay="canStay" @hit="emit('hit')" @stay="emit('stay')" />
    </div>

    <!-- Flip Three forced-draw notice -->
    <div
      v-else-if="showFlipThreePrompt"
      class="mt-auto rounded-md bg-warning-muted p-4 text-center"
    >
      <p class="font-semibold text-warning">
        {{
          t(
            'flip7.table.flipThreePrompt',
            { count: store.myRoundPlayer?.flipThreeRemaining ?? 0 },
            store.myRoundPlayer?.flipThreeRemaining ?? 0
          )
        }}
      </p>
      <button class="ui-btn-primary btn-warning mt-3" type="button" @click="emit('hit')">
        {{ t('flip7.table.drawCard') }}
      </button>
    </div>

    <!-- Idle player: the host can move on -->
    <SkipIdleTurn
      v-if="store.isHost && round && awaitedNames.length > 0"
      class="mt-auto pt-4 text-center"
      :turn-key="round.turnKey"
      :names="awaitedNames"
      :help="t('flip7.table.skipHelp')"
      :pending="skipPending"
      test-id="flip7-skip"
      @skip="emit('skip', $event)"
    />

    <!-- Action target picker modal -->
    <ActionTargetPicker
      v-if="store.hasPendingActionToResolve && round?.pendingAction"
      :pending-action="round.pendingAction"
      :players="store.room?.players ?? []"
      :my-player-id="store.playerId"
      @choose-target="(id) => emit('choose-target', id)"
    />

    <!-- Card draw toast (personal + other players) -->
    <CardDrawToast
      v-if="store.drawnCard"
      :key="store.drawnCardKey"
      :card="store.drawnCard"
      :drawer-name="store.drawnCardDrawerName"
    />

    <!-- Action announcement (all players) -->
    <ActionAnnouncement v-if="store.actionAnnouncement" :announcement="store.actionAnnouncement" />
  </div>
</template>

<style scoped>
.btn-warning {
  background: var(--color-warning);
  color: var(--color-canvas);
}

.btn-warning:hover:not(:disabled) {
  background: var(--color-warning);
}
</style>
