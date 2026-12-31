<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import ScoreStandings, { type StandingEntry } from '@platform/components/ScoreStandings.vue';
import type { RoomView } from '@shared/types';
import { ITEMS_PER_TOPIC, POINTS_EXACT, TIERS } from '@shared/constants';
import { pointsForItem } from '@shared/rules';
import TierBoard from './TierBoard.vue';

const props = defineProps<{
  room: RoomView;
  myId: string;
  isHost: boolean;
  pending: boolean;
}>();
const { t } = useI18n();
const emit = defineEmits<{ next: [] }>();

const isLast = computed(() => props.room.currentRound >= props.room.totalRounds);
const myList = computed(() => props.room.result?.lists[props.myId]);
const myGain = computed(() => props.room.result?.pointsGained[props.myId] ?? 0);

const entries = computed(() =>
  (props.room.result?.items ?? []).map(({ median, dispute }, index) => {
    const mine = myList.value?.[index];
    return {
      name: props.room.topic?.items[index] ?? '',
      // Between two tiers the item goes to the better one and gets a note.
      tier: Math.floor(median),
      between: Number.isInteger(median)
        ? ''
        : `${TIERS[Math.floor(median)]}/${TIERS[Math.ceil(median)]}`,
      dispute,
      mine: mine === undefined ? '' : TIERS[mine]!,
      points: mine === undefined ? 0 : pointsForItem(mine, median),
      votes: TIERS.map((name, tier) => ({
        name,
        players: props.room.players
          .filter((player) => props.room.result?.lists[player.id]?.[index] === tier)
          .map((player) => player.name)
          .join(', '),
      })).filter((vote) => vote.players),
    };
  })
);
const inTier = (tier: number) => entries.value.filter((entry) => entry.tier === tier);
/** What the group disagrees about most; null when everyone agrees on everything. */
const disputed = computed(() => {
  const top = [...entries.value].sort((a, b) => b.dispute - a.dispute)[0];
  return top && top.dispute > 0 ? top : null;
});
const standings = computed<StandingEntry[]>(() =>
  props.room.scores.map((score) => ({
    id: score.playerId,
    name: score.name,
    points: score.points,
    delta: props.room.result?.pointsGained[score.playerId] ?? 0,
  }))
);
const formatPoints = (count: number) =>
  t(count === 1 ? 'tierlist.gameOver.point' : 'tierlist.gameOver.points', { count });
</script>
<template>
  <section class="ui-panel" data-testid="tierlist-reveal" aria-labelledby="tierlist-reveal-title">
    <p class="text-sm text-muted-foreground">
      {{ t('tierlist.progress', { round: room.currentRound, total: room.totalRounds }) }}
      · {{ t('tierlist.reveal.groupList') }}
    </p>
    <h2 id="tierlist-reveal-title" class="topic mt-1 font-semibold" data-phase-focus tabindex="-1">
      {{ room.topic?.title }}
    </h2>
    <p class="mt-1" data-testid="tierlist-gain">
      {{
        myList
          ? t('tierlist.reveal.gained', { points: myGain, max: ITEMS_PER_TOPIC * POINTS_EXACT })
          : t('tierlist.reveal.noList')
      }}
    </p>

    <TierBoard v-slot="{ tier }" class="mt-3" data-testid="tierlist-group-board">
      <div
        v-for="entry in inTier(tier)"
        :key="entry.name"
        class="chip"
        :class="{ 'chip--exact': entry.points === POINTS_EXACT, 'chip--near': entry.points === 1 }"
      >
        <strong>{{ entry.name }}</strong>
        <span v-if="entry.between" class="note">{{ entry.between }}</span>
        <span v-if="entry.mine" class="note">
          <span aria-hidden="true">{{ entry.points === POINTS_EXACT ? '✓ ' : '' }}</span>{{
            t('tierlist.reveal.mine', { tier: entry.mine })
          }}
        </span>
      </div>
    </TierBoard>

    <div v-if="disputed" class="disputed mt-4" data-testid="tierlist-disputed">
      <h3 class="ui-section-label">🔥 {{ t('tierlist.reveal.disputed') }}</h3>
      <p class="mt-1 text-lg font-semibold">{{ disputed.name }}</p>
      <p v-for="vote in disputed.votes" :key="vote.name" class="text-sm">
        <strong>{{ vote.name }}:</strong> {{ vote.players }}
      </p>
    </div>

    <button
      v-if="isHost"
      class="ui-btn-primary mt-5"
      type="button"
      data-testid="tierlist-next-button"
      :disabled="pending"
      @click="emit('next')"
    >
      {{
        pending
          ? t('tierlist.reveal.loading')
          : isLast
            ? t('tierlist.reveal.final')
            : t('tierlist.reveal.next')
      }}
    </button>
    <p v-else class="mt-5 text-muted-foreground" role="status">
      {{ t('tierlist.reveal.waitingForHost') }}
    </p>

    <details class="all mt-5" data-testid="tierlist-all">
      <summary>{{ t('tierlist.reveal.all') }}</summary>
      <ul class="mt-2 grid gap-3">
        <li v-for="entry in entries" :key="entry.name">
          <strong>{{ entry.name }}</strong>
          <p v-for="vote in entry.votes" :key="vote.name" class="text-sm text-muted-foreground">
            {{ vote.name }}: {{ vote.players }}
          </p>
        </li>
      </ul>
    </details>

    <ScoreStandings
      :entries="standings"
      :my-id="myId"
      :format-points="formatPoints"
      test-id="tierlist-standings"
      class="mt-6"
    />
  </section>
</template>

<style scoped>
.topic {
  font-size: clamp(1.375rem, 5vw, 2rem);
  line-height: 1.25;
}
.chip {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 0 0.5rem;
  min-width: 0;
  max-width: 100%;
  padding: 0.25rem 0.625rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-elevated);
  overflow-wrap: anywhere;
}
.chip--exact {
  border-color: var(--color-success);
}
.chip--near {
  border-color: var(--color-warning);
}
.note {
  color: var(--color-muted-foreground);
  font-size: 0.75rem;
}
.disputed {
  padding: 0.75rem 1rem;
  border: 1px solid var(--color-tierlist);
  border-radius: var(--radius-md, 0.5rem);
  background: var(--color-tierlist-muted);
  overflow-wrap: anywhere;
}
.all summary {
  min-height: 2.75rem;
  padding: 0.625rem 0;
  color: var(--color-tierlist);
  font-weight: 600;
  cursor: pointer;
}
</style>
