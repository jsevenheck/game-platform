<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import SettingStepper from '@platform/components/SettingStepper.vue';
import type { RoomView, TeamId } from '@shared/types';
import {
  MAX_ROUNDS,
  MAX_TURN_SECONDS,
  MIN_PLAYERS,
  MIN_ROUNDS,
  MIN_TEAM_SIZE,
  MIN_TURN_SECONDS,
  TURN_SECONDS_STEP,
} from '@shared/constants';
import { TEAMS, countTurns } from '@shared/rules';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  canStart: boolean;
  pending: boolean;
  settingsPending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{
  start: [];
  updateSettings: [settings: { rounds: number; turnSeconds: number }];
  switchTeam: [team: TeamId];
  shuffle: [];
}>();

const teams = computed(() =>
  TEAMS.map((id) => ({ id, players: props.room.players.filter((player) => player.team === id) }))
);
const myTeam = computed(() => props.room.players.find((player) => player.id === props.myId)?.team);
const connected = computed(() => props.room.players.filter((player) => player.connected).length);
const turns = computed(() =>
  countTurns(props.room.rounds, teams.value[0]!.players.length, teams.value[1]!.players.length)
);
/** Pure playing time plus roughly 15 seconds between two turns. */
const minutes = computed(() =>
  Math.max(1, Math.round((turns.value * (props.room.turnSeconds + 15)) / 60))
);

function change(settings: Partial<{ rounds: number; turnSeconds: number }>) {
  emit('updateSettings', {
    rounds: props.room.rounds,
    turnSeconds: props.room.turnSeconds,
    ...settings,
  });
}
const formatSeconds = (value: number) => t('wortsperre.seconds', { n: value });
</script>
<template>
  <section class="ui-panel" data-testid="wortsperre-lobby" aria-labelledby="wortsperre-lobby-title">
    <h2 id="wortsperre-lobby-title" class="text-xl font-semibold" data-phase-focus tabindex="-1">
      {{ t('wortsperre.lobby.title') }}
    </h2>
    <h3 class="ui-section-label mt-4">{{ t('wortsperre.lobby.rulesTitle') }}</h3>
    <ol class="rules mt-2 text-muted-foreground">
      <li>{{ t('wortsperre.lobby.ruleExplain') }}</li>
      <li>{{ t('wortsperre.lobby.ruleBuzz') }}</li>
      <li>{{ t('wortsperre.lobby.ruleScore') }}</li>
    </ol>

    <div class="teams mt-5">
      <section
        v-for="team in teams"
        :key="team.id"
        class="team"
        :class="`team--${team.id}`"
        :aria-labelledby="`wortsperre-team-${team.id}`"
        :data-testid="`wortsperre-team-${team.id}`"
      >
        <h3 :id="`wortsperre-team-${team.id}`" class="font-semibold">
          {{ t(`wortsperre.team.${team.id}`) }}
        </h3>
        <ul class="ui-player-list mt-2">
          <li
            v-for="player in team.players"
            :key="player.id"
            class="ui-player-item"
            :class="{ me: player.id === myId }"
          >
            <span class="player-name">{{ player.name }}</span>
            <span v-if="player.isHost" class="ui-badge">{{ t('wortsperre.lobby.host') }}</span>
            <span v-if="!player.connected" class="ui-badge">{{
              t('wortsperre.lobby.disconnected')
            }}</span>
          </li>
        </ul>
        <p v-if="team.players.length === 0" class="mt-2 text-sm text-muted-foreground">
          {{ t('wortsperre.lobby.emptyTeam') }}
        </p>
        <button
          v-if="team.id !== myTeam"
          class="ui-btn-secondary mt-3"
          type="button"
          :disabled="settingsPending || pending"
          :data-testid="`wortsperre-join-${team.id}`"
          @click="emit('switchTeam', team.id)"
        >
          {{ t('wortsperre.lobby.join') }}
        </button>
      </section>
    </div>
    <button
      v-if="isHost"
      class="ui-btn-secondary mt-3"
      type="button"
      :disabled="settingsPending || pending"
      data-testid="wortsperre-shuffle"
      @click="emit('shuffle')"
    >
      {{ t('wortsperre.lobby.shuffle') }}
    </button>

    <div v-if="isHost" class="settings mt-5">
      <SettingStepper
        :label="t('wortsperre.lobby.rounds')"
        :value="room.rounds"
        :min="MIN_ROUNDS"
        :max="MAX_ROUNDS"
        :disabled="settingsPending"
        test-id="wortsperre-rounds"
        @change="change({ rounds: $event })"
      />
      <SettingStepper
        :label="t('wortsperre.lobby.turnSeconds')"
        :value="room.turnSeconds"
        :min="MIN_TURN_SECONDS"
        :max="MAX_TURN_SECONDS"
        :step="TURN_SECONDS_STEP"
        :format="formatSeconds"
        :disabled="settingsPending"
        test-id="wortsperre-seconds"
        @change="change({ turnSeconds: $event })"
      />
    </div>
    <p class="mt-4 text-muted-foreground" data-testid="wortsperre-settings">
      {{ t('wortsperre.lobby.duration', { turns, seconds: room.turnSeconds, minutes }) }}
    </p>
    <p class="mt-1 text-muted-foreground" aria-live="polite">
      {{
        connected < MIN_PLAYERS || canStart
          ? t('wortsperre.lobby.summary', {
              connected,
              total: room.players.length,
              min: MIN_PLAYERS,
            })
          : t('wortsperre.lobby.unbalanced', { min: MIN_TEAM_SIZE })
      }}
    </p>
    <button
      v-if="isHost"
      class="ui-btn-primary ui-btn-lg mt-4"
      type="button"
      data-testid="wortsperre-start"
      :disabled="!canStart || pending || settingsPending"
      @click="emit('start')"
    >
      {{ t('wortsperre.lobby.start') }}
    </button>
    <p v-else class="mt-4 text-muted-foreground" role="status">
      {{ t('wortsperre.lobby.waitingForHost') }}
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
  color: var(--color-wortsperre);
  font-weight: 700;
}
.teams {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: 0.75rem;
}
.team {
  --team: #60a5fa;
  padding: 0.875rem;
  border: 1px solid var(--color-border-strong);
  border-top: 4px solid var(--team);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-card);
}
.team--b {
  --team: #fbbf24;
}
.team h3 {
  color: var(--team);
}
.me {
  border-color: var(--team);
}
.player-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.settings {
  display: grid;
  gap: 0.75rem;
}
</style>
