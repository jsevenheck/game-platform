<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { getClientGame } from '../games/index';
import { useModalDialog } from '../composables/useModalDialog';

defineOptions({ inheritAttrs: false });
const props = defineProps<{ gameId: string; variant?: 'icon' | 'link' }>();
const { t, te } = useI18n();

const open = ref(false);
const dialogRef = ref<HTMLElement | null>(null);
useModalDialog(dialogRef, { onEscape: () => (open.value = false) });

const key = computed(() => `rules.${props.gameId}`);
const game = computed(() => getClientGame(props.gameId)?.definition);
const lines = computed(() => (te(key.value) ? t(key.value).split('\n') : []));
</script>

<template>
  <!-- Attributes such as class land on the button. A parent's scoped styles do not reach it
       (this component has several root nodes), hence the variants. -->
  <button
    v-if="lines.length > 0"
    v-bind="$attrs"
    :class="variant && `rules-btn-${variant}`"
    type="button"
    aria-haspopup="dialog"
    :aria-label="t('rulesDialog.openFor', { game: game?.name ?? '' })"
    data-testid="rules-open"
    @click="open = true"
  >
    <span v-if="variant === 'icon'" aria-hidden="true">?</span>
    <template v-else>{{ t('rulesDialog.open') }}</template>
  </button>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="ui-overlay rules-overlay" @click.self="open = false">
        <div
          ref="dialogRef"
          class="ui-dialog rules-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-title"
          data-testid="rules-dialog"
        >
          <!-- Focus starts at the top: the dialog scrolls when the text is enlarged. -->
          <h2 id="rules-title" class="rules-title" tabindex="-1" data-autofocus>
            {{ t('rulesDialog.title', { game: game?.name ?? '' }) }}
          </h2>
          <p v-if="game" class="rules-players">
            {{ t('common.playersRange', { min: game.minPlayers, max: game.maxPlayers }) }}
          </p>
          <!-- Focusable, so the keyboard can scroll it on small screens. -->
          <ol class="rules-list" tabindex="0">
            <li v-for="line in lines" :key="line">{{ line }}</li>
          </ol>
          <button
            class="ui-btn-primary rules-close"
            type="button"
            data-testid="rules-close"
            @click="open = false"
          >
            {{ t('rulesDialog.close') }}
          </button>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
/* Above the teleported controls of the game view (z 10000). */
.rules-overlay {
  z-index: 10001;
}

.rules-dialog {
  display: flex;
  flex-direction: column;
  padding: min(2.5rem, 40px) min(2rem, 32px);
  text-align: left;
}

.rules-title {
  font-size: 1.25rem;
  font-weight: 700;
  overflow-wrap: anywhere;
  outline: none;
}

.rules-players {
  margin-top: 0.25rem;
  color: var(--color-muted-foreground);
  font-size: 0.875rem;
}

.rules-list {
  display: grid;
  gap: 0.625rem;
  flex: 0 1 auto;
  min-height: 160px;
  margin: 1rem 0 1.25rem;
  padding-left: 1.5rem;
  overflow-y: auto;
  list-style: decimal;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

.rules-list li::marker {
  color: var(--color-accent);
  font-weight: 700;
}

.rules-btn-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 2.25rem;
  padding: 0.4rem 0.5rem;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-pill);
  background: rgba(12, 12, 20, 0.9);
  color: var(--color-muted);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}

.rules-btn-icon:hover {
  color: var(--color-foreground);
}

@media (pointer: coarse) {
  .rules-btn-icon {
    min-width: 2.75rem;
    min-height: 2.75rem;
  }
}

/* Inside the game view's control bar when text is enlarged on a small screen. */
@container game-controls (max-width: 14em) {
  .rules-btn-icon {
    min-width: 44px;
    padding-inline: 0;
  }
}

.rules-btn-link {
  min-height: 2.75rem;
  padding: 0 0.5rem;
  border: 0;
  background: none;
  color: var(--color-accent);
  font: inherit;
  font-size: 0.875rem;
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 0.2em;
  cursor: pointer;
}

.rules-close {
  flex: none;
}
</style>
