<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';
import { CHOOSE_SECONDS } from '@shared/constants';
import { useCountdown } from '../composables/useCountdown';
import TurnHeader from './TurnHeader.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  deadlineAt: number | null;
  pending: boolean;
}>();
const emit = defineEmits<{ choose: [choice: number]; skip: [] }>();
const { t } = useI18n();
const secondsLeft = useCountdown(() => props.deadlineAt);
const isDrawer = computed(() => props.room.drawerId === props.myId);
const drawer = computed(() =>
  props.room.players.find((player) => player.id === props.room.drawerId)
);
const formatPoints = (count: number) =>
  t(count === 1 ? 'pinselblitz.point' : 'pinselblitz.points', { count });
</script>
<template>
  <section
    class="ui-panel"
    data-testid="pinselblitz-choosing"
    aria-labelledby="pinselblitz-choosing-title"
  >
    <TurnHeader :room="room" :seconds-left="secondsLeft" :total-seconds="CHOOSE_SECONDS" />
    <h2
      id="pinselblitz-choosing-title"
      class="mt-4 text-2xl font-semibold"
      data-phase-focus
      tabindex="-1"
    >
      {{
        isDrawer
          ? t('pinselblitz.choosing.yourTurn')
          : t('pinselblitz.choosing.theirTurn', { name: drawer?.name ?? '' })
      }}
    </h2>
    <p class="mt-1 text-muted-foreground">
      {{ t(isDrawer ? 'pinselblitz.choosing.pick' : 'pinselblitz.choosing.wait') }}
    </p>
    <div v-if="isDrawer" class="choices mt-4">
      <button
        v-for="(word, index) in room.me.choices"
        :key="word"
        class="choice"
        type="button"
        :disabled="pending"
        data-testid="pinselblitz-choice"
        @click="emit('choose', index)"
      >
        {{ word }}
      </button>
    </div>
    <template v-else>
      <ScoreStandings
        class="mt-5"
        :entries="room.players"
        :my-id="myId"
        :format-points="formatPoints"
        test-id="pinselblitz-standings"
      />
      <button
        v-if="isHost"
        class="ui-btn-secondary mt-5"
        type="button"
        :disabled="pending"
        data-testid="pinselblitz-skip"
        @click="emit('skip')"
      >
        {{ t('pinselblitz.skip') }}
      </button>
    </template>
  </section>
</template>

<style scoped>
.choices {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
  gap: 0.75rem;
}
.choice {
  min-height: 4rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-pinselblitz);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-pinselblitz-muted);
  font-size: 1.25rem;
  font-weight: 700;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.choice:hover,
.choice:focus-visible {
  background: var(--color-pinselblitz);
  color: #111118;
}
.choice:focus-visible {
  outline: 2px solid var(--color-foreground);
  outline-offset: 2px;
}
</style>
