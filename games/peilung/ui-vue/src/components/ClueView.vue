<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import type { RoomView } from '@shared/types';
import { MAX_CLUE_LENGTH } from '@shared/constants';
import { containsNumber } from '@shared/rules';
import ScaleTrack from './ScaleTrack.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  /** Name of the running action, if any. */
  pending: string | null;
}>();
const { t } = useI18n();
const emit = defineEmits<{ swap: []; submit: [clue: string]; skip: [] }>();
const clue = ref('');
const validationError = ref('');

const isGiver = computed(() => props.room.clueGiverId === props.myId);
const giver = computed(() =>
  props.room.players.find((player) => player.id === props.room.clueGiverId)
);

function submit() {
  if (props.pending) return;
  const value = clue.value.trim();
  validationError.value = !value
    ? t('peilung.clue.errorEmpty')
    : containsNumber(value)
      ? t('peilung.clue.errorNumber')
      : '';
  if (!validationError.value) emit('submit', value);
}
</script>
<template>
  <section class="ui-panel" data-testid="peilung-clue" aria-labelledby="peilung-clue-title">
    <p class="text-sm text-muted-foreground">
      {{ t('peilung.progress', { round: room.currentRound, total: room.totalRounds }) }}
    </p>
    <template v-if="isGiver">
      <h2 id="peilung-clue-title" class="mt-2 text-xl font-semibold" data-phase-focus tabindex="-1">
        {{ t('peilung.clue.yourTurn') }}
      </h2>
      <p class="mt-1 text-muted-foreground">{{ t('peilung.clue.instruction') }}</p>
      <ScaleTrack
        v-if="room.scale"
        class="mt-5"
        :left="room.scale.left"
        :right="room.scale.right"
        :target="room.me.target"
      />
      <p class="sr-only" data-testid="peilung-target-text">
        {{ t('peilung.clue.targetText', { value: room.me.target ?? 0 }) }}
      </p>
      <button
        v-if="room.me.canSwapScale"
        class="ui-btn-ghost mt-4"
        type="button"
        :disabled="pending !== null"
        data-testid="peilung-swap"
        @click="emit('swap')"
      >
        {{ t('peilung.clue.swap') }}
      </button>
      <form class="mt-4" novalidate @submit.prevent="submit">
        <label class="ui-section-label" for="peilung-clue-input">
          {{ t('peilung.clue.label') }}
        </label>
        <input
          id="peilung-clue-input"
          v-model="clue"
          class="ui-input"
          type="text"
          :maxlength="MAX_CLUE_LENGTH"
          autocomplete="off"
          enterkeyhint="send"
          :aria-invalid="validationError ? 'true' : 'false'"
          aria-describedby="peilung-clue-help peilung-clue-error"
          :placeholder="t('peilung.clue.placeholder')"
          data-testid="peilung-clue-input"
        />
        <p id="peilung-clue-help" class="mt-2 text-sm text-muted-foreground">
          {{ t('peilung.clue.help') }}
        </p>
        <p
          v-if="validationError"
          id="peilung-clue-error"
          class="mt-1 text-sm text-danger"
          role="alert"
        >
          {{ validationError }}
        </p>
        <button
          class="ui-btn-primary mt-4"
          type="submit"
          :disabled="pending !== null"
          data-testid="peilung-clue-submit"
        >
          {{ t('peilung.clue.submit') }}
        </button>
      </form>
    </template>
    <template v-else>
      <h2 id="peilung-clue-title" class="mt-2 text-xl font-semibold" data-phase-focus tabindex="-1">
        {{ t('peilung.clue.waitTitle', { name: giver?.name ?? '' }) }}
      </h2>
      <p class="mt-1 text-muted-foreground" role="status">
        {{
          giver?.connected
            ? t('peilung.clue.waitText')
            : t('peilung.clue.giverOffline', { name: giver?.name ?? '' })
        }}
      </p>
      <ScaleTrack
        v-if="room.scale"
        class="mt-5"
        :left="room.scale.left"
        :right="room.scale.right"
      />
      <div v-if="isHost" class="mt-5">
        <button
          class="ui-btn-secondary"
          type="button"
          :disabled="pending !== null"
          aria-describedby="peilung-skip-turn-help"
          data-testid="peilung-skip"
          @click="emit('skip')"
        >
          {{ t('peilung.clue.skip') }}
        </button>
        <p id="peilung-skip-turn-help" class="mt-2 text-sm text-muted-foreground">
          {{ t('peilung.clue.skipHelp') }}
        </p>
      </div>
    </template>
  </section>
</template>
