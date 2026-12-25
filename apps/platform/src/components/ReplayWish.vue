<script setup lang="ts">
import { computed, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { usePartyStore } from '../stores/party';
import { usePartySocket } from '../composables/usePartySocket';
import { usePartyRequests } from '../composables/usePartyRequests';
import { localizeError } from '../i18n/serverError';

/**
 * After a match: guests tell the host that they want another round, and
 * everyone sees who does. The decision itself stays with the host.
 */
const { t } = useI18n();
const store = usePartyStore();
const { request } = usePartyRequests(usePartySocket());
const pending = ref(false);
const error = ref('');

const wishes = computed(() => store.party?.activeMatch?.replayWishes ?? []);
const hasWished = computed(() => !!store.playerId && wishes.value.includes(store.playerId));
const names = computed(() =>
  (store.party?.members ?? [])
    .filter((member) => wishes.value.includes(member.playerId))
    .map((member) => member.name)
);

async function wish() {
  if (pending.value) return;
  pending.value = true;
  error.value = '';
  const res = await request('wantReplay', {});
  if (!res) return;
  pending.value = false;
  if (!res.ok) error.value = res.error;
}
</script>

<template>
  <div class="replay-wish" :class="{ 'replay-wish--filled': !store.isHost || names.length > 0 }">
    <button
      v-if="!store.isHost && !hasWished"
      class="ui-btn-primary"
      type="button"
      :disabled="pending"
      data-testid="replay-wish"
      @click="wish"
    >
      {{ t('replay.wish') }}
    </button>
    <p class="replay-wish-names" role="status" data-testid="replay-wishes">
      {{ names.length > 0 ? t('replay.wishes', { names: names.join(', ') }) : '' }}
    </p>
    <p v-if="error" class="text-sm text-danger" role="alert">{{ localizeError(error) }}</p>
  </div>
</template>

<style scoped>
.replay-wish {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  max-width: 100%;
}

/* No gap while there is nothing to show; the empty status line stays for screen readers. */
.replay-wish--filled {
  margin-block: 0.75rem;
}

.replay-wish-names {
  color: var(--color-foreground);
  font-size: 0.875rem;
  text-align: center;
  overflow-wrap: anywhere;
}
</style>
