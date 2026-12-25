<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import TeamScores from './TeamScores.vue';

const props = defineProps<{ room: RoomView; myId: string; isHost: boolean; pending: boolean }>();
const { t } = useI18n();
const emit = defineEmits<{ start: []; skip: [] }>();

const explainer = computed(() =>
  props.room.players.find((player) => player.id === props.room.explainerId)
);
const isExplainer = computed(() => props.room.explainerId === props.myId);
const isMyTeam = computed(
  () =>
    props.room.players.find((player) => player.id === props.myId)?.team === props.room.activeTeam
);
const teamName = computed(() => t(`wortsperre.team.${props.room.activeTeam ?? 'a'}`));
</script>
<template>
  <section class="ui-panel" data-testid="wortsperre-ready" aria-labelledby="wortsperre-ready-title">
    <p class="text-sm text-muted-foreground">
      {{ t('wortsperre.progress', { turn: room.currentTurn, total: room.totalTurns }) }} ·
      {{ teamName }}
    </p>
    <h2
      id="wortsperre-ready-title"
      class="mt-2 text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{
        isExplainer
          ? t('wortsperre.ready.yourTurn')
          : t('wortsperre.ready.explains', { name: explainer?.name ?? '' })
      }}
    </h2>
    <p class="mt-2 text-muted-foreground" role="status">
      <template v-if="isExplainer">{{ t('wortsperre.ready.explainerText') }}</template>
      <template v-else-if="explainer && !explainer.connected">{{
        t('wortsperre.ready.offline', { name: explainer.name })
      }}</template>
      <template v-else-if="isMyTeam">{{ t('wortsperre.ready.guesserText') }}</template>
      <template v-else>{{ t('wortsperre.ready.watcherText') }}</template>
    </p>
    <button
      v-if="isExplainer"
      class="ui-btn-primary ui-btn-lg mt-5"
      type="button"
      :disabled="pending"
      data-testid="wortsperre-go"
      @click="emit('start')"
    >
      {{ t('wortsperre.ready.go') }}
    </button>
    <TeamScores class="mt-6" :room="room" :my-id="myId" />
    <button
      v-if="isHost && !isExplainer"
      class="ui-btn-secondary mt-5"
      type="button"
      :disabled="pending"
      data-testid="wortsperre-skip"
      @click="emit('skip')"
    >
      {{ t('wortsperre.ready.skip') }}
    </button>
  </section>
</template>
