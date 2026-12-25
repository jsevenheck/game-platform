<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import SettingStepper from '@platform/components/SettingStepper.vue';
import type { Mode, RoomView } from '@shared/types';
import { MAX_PASSES, MIN_PASSES, MIN_PLAYERS, MIN_PLAYERS_VERSUS } from '@shared/constants';

const props = defineProps<{
  room: RoomView;
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{
  start: [];
  updateSettings: [settings: { passes: number; mode: Mode }];
}>();

const MODES: Mode[] = ['coop', 'versus'];
const connected = computed(() => props.room.players.filter((player) => player.connected).length);
const needed = computed(() => (props.room.mode === 'versus' ? MIN_PLAYERS_VERSUS : MIN_PLAYERS));

function change(settings: Partial<{ passes: number; mode: Mode }>) {
  emit('updateSettings', { passes: props.room.passes, mode: props.room.mode, ...settings });
}
</script>
<template>
  <section class="ui-panel" data-testid="peilung-lobby" aria-labelledby="peilung-lobby-title">
    <h2 id="peilung-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('peilung.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('peilung.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>{{ t('peilung.lobby.ruleClue') }}</li>
      <li>{{ t('peilung.lobby.ruleGuess') }}</li>
      <li>{{ t('peilung.lobby.ruleScore') }}</li>
    </ol>

    <fieldset v-if="isHost" class="mt-5" :disabled="settingsPending">
      <legend class="ui-section-label">{{ t('peilung.lobby.mode') }}</legend>
      <div class="modes mt-2">
        <button
          v-for="mode in MODES"
          :key="mode"
          class="mode"
          :class="{ 'mode--active': mode === room.mode }"
          type="button"
          :aria-pressed="mode === room.mode"
          :data-testid="`peilung-mode-${mode}`"
          @click="mode !== room.mode && change({ mode })"
        >
          <strong>{{ t(`peilung.mode.${mode}`) }}</strong>
          <span class="text-sm text-muted-foreground">{{ t(`peilung.mode.${mode}Text`) }}</span>
        </button>
      </div>
      <SettingStepper
        class="mt-4"
        :label="t('peilung.lobby.passes')"
        :value="room.passes"
        :min="MIN_PASSES"
        :max="MAX_PASSES"
        :disabled="settingsPending"
        test-id="peilung-passes"
        @change="change({ passes: $event })"
      />
    </fieldset>
    <p v-else class="mt-5" data-testid="peilung-settings">
      <strong>{{ t(`peilung.mode.${room.mode}`) }}</strong> ·
      {{ t(`peilung.mode.${room.mode}Text`) }}
    </p>

    <ul class="ui-player-list mt-5" :aria-label="t('peilung.lobby.players')">
      <li v-for="player in room.players" :key="player.id" class="ui-player-item">
        <span class="ui-avatar" aria-hidden="true">{{ player.name.charAt(0).toUpperCase() }}</span>
        <span>{{ player.name }}</span>
        <span v-if="player.isHost" class="ui-badge">{{ t('peilung.lobby.host') }}</span>
        <span v-if="!player.connected" class="ui-badge">{{ t('peilung.lobby.disconnected') }}</span>
      </li>
    </ul>
    <p class="mt-3 text-muted-foreground" aria-live="polite">
      {{ t('peilung.lobby.summary', { connected, total: room.players.length, min: needed }) }}
    </p>
    <button
      v-if="isHost"
      class="ui-btn-primary ui-btn-lg mt-4"
      type="button"
      data-testid="peilung-start"
      :disabled="!canStart || pending || settingsPending"
      @click="emit('start')"
    >
      {{ t('peilung.lobby.start') }}
    </button>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('peilung.lobby.waitingForHost') }}
    </p>
  </section>
</template>

<style scoped>
.rules {
  display: grid;
  gap: 0.375rem;
  padding-left: 1.25rem;
  list-style: decimal;
}
.rules li::marker {
  color: var(--color-peilung);
  font-weight: 700;
}
.modes {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: 0.625rem;
}
.mode {
  display: grid;
  gap: 0.125rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
  text-align: left;
  cursor: pointer;
}
.mode:focus-visible {
  outline: 2px solid var(--color-peilung);
  outline-offset: 2px;
}
.mode--active {
  border-color: var(--color-peilung);
  background: var(--color-peilung-muted);
}
</style>
