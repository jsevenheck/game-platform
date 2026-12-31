<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { playerCountGap, supportedPlayerCounts } from '../../composables/playerCount';
import { clientGameRegistry } from '../../games';
import GameLibraryGrid from './GameLibraryGrid.vue';
import PublicLobbiesSection from './PublicLobbiesSection.vue';

const { t } = useI18n();

const groupSizes = supportedPlayerCounts(clientGameRegistry.map((game) => game.definition));
const groupSize = ref<number | null>(null);
const visibleGames = computed(() => {
  const size = groupSize.value;
  if (size === null) return clientGameRegistry;
  return clientGameRegistry.filter((game) => playerCountGap(game.definition, size) === 0);
});

defineProps<{
  ctaDismissed: boolean;
}>();

const emit = defineEmits<{
  selectGame: [gameId: string];
  joinRoom: [{ inviteCode: string }];
  hostRequested: [];
  dismissCta: [];
}>();
</script>

<template>
  <div class="browse-panel">
    <!-- Host CTA: shown until dismissed. An empty Live Rooms section is exactly
         when hosting is useful, so visibility does not depend on lobby count. -->
    <Transition name="fade">
      <div v-if="!ctaDismissed" class="browse-cta" data-testid="browse-cta">
        <div class="browse-cta-text">
          <p class="browse-cta-title">{{ t('home.cta.title') }}</p>
          <p class="browse-cta-sub">{{ t('home.cta.subtitle') }}</p>
        </div>
        <div class="browse-cta-actions">
          <button
            type="button"
            class="ui-btn-primary browse-cta-btn"
            data-testid="browse-cta-host"
            @click="emit('hostRequested')"
          >
            {{ t('home.cta.host') }}
          </button>
          <button
            type="button"
            class="ui-btn-ghost browse-cta-dismiss"
            :aria-label="t('common.dismiss')"
            data-testid="browse-cta-dismiss"
            @click="emit('dismissCta')"
          >
            ✕
          </button>
        </div>
      </div>
    </Transition>

    <div class="browse-columns">
      <section class="browse-lobbies" :aria-label="t('home.liveRooms')">
        <PublicLobbiesSection @join-room="(p) => emit('joinRoom', p)" />
      </section>

      <section class="browse-library" aria-labelledby="home-library-heading">
        <h2 id="home-library-heading" class="ui-section-label">{{ t('home.library') }}</h2>
        <div class="browse-filter">
          <label for="group-size" class="browse-filter-label">{{ t('home.groupSize') }}</label>
          <select
            id="group-size"
            v-model="groupSize"
            class="ui-input browse-filter-select"
            data-testid="group-size"
          >
            <option :value="null">{{ t('home.groupSizeAny') }}</option>
            <option v-for="size in groupSizes" :key="size" :value="size">{{ size }}</option>
          </select>
          <p class="browse-filter-result" role="status">
            {{ groupSize === null ? '' : t('home.groupSizeResult', visibleGames.length) }}
          </p>
        </div>
        <GameLibraryGrid
          :games="visibleGames"
          interactive
          data-testid="browse-game-library"
          @select="(id) => emit('selectGame', id)"
        />
      </section>
    </div>
  </div>
</template>

<style scoped>
.browse-panel {
  width: 100%;
}

.browse-cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.875rem 1rem;
  margin-bottom: 1.25rem;
  background: var(--color-elevated);
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg);
}

.browse-cta-title {
  font-size: 0.95rem;
  font-weight: 700;
  color: var(--color-foreground);
}

.browse-cta-sub {
  font-size: 0.78rem;
  color: var(--color-muted-foreground);
  margin-top: 0.125rem;
}

.browse-cta-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
  flex: 0 0 auto;
  max-width: 100%;
}

.browse-cta-btn {
  padding: 0.55rem 1rem;
  font-size: 0.85rem;
  max-width: 100%;
}

.browse-cta-dismiss {
  min-width: 44px;
  min-height: 44px;
  padding: 0.3rem 0.55rem;
  font-size: 0.8rem;
  line-height: 1;
}

.browse-columns {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
}

@media (min-width: 1024px) {
  .browse-columns {
    grid-template-columns: minmax(280px, 0.9fr) 1.4fr;
    align-items: start;
  }
}

.browse-lobbies {
  min-width: 0;
}

.browse-library {
  min-width: 0;
}

.browse-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.75rem;
  margin-bottom: 1rem;
}

.browse-filter-label {
  font-size: 0.875rem;
  font-weight: 600;
}

.browse-filter-select {
  width: auto;
  max-width: 100%;
  min-height: 2.75rem;
  padding-block: 0.4rem;
}

.browse-filter-result {
  font-size: 0.8rem;
  color: var(--color-muted);
}

/* Mobile: stack CTA text and actions vertically so the text isn't squeezed. */
@media (max-width: 639px) {
  .browse-cta {
    flex-direction: column;
    gap: 0.75rem;
    text-align: center;
  }

  .browse-cta-actions {
    justify-content: center;
  }
}
</style>
