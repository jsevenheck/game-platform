<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { buildInviteLink } from '../composables/inviteLink';

const props = defineProps<{ inviteCode: string }>();
const { t } = useI18n();

const status = ref<'idle' | 'copied' | 'manual'>('idle');
const link = ref('');
let resetTimer: ReturnType<typeof setTimeout> | undefined;

async function invite(): Promise<void> {
  clearTimeout(resetTimer);
  status.value = 'idle';
  link.value = buildInviteLink(window.location.origin, props.inviteCode);

  // The native share sheet is for phones; on desktop copying is what people expect.
  if (
    typeof window.navigator.share === 'function' &&
    window.matchMedia('(pointer: coarse)').matches
  ) {
    try {
      await window.navigator.share({
        text: t('party.inviteText', { code: props.inviteCode }),
        url: link.value,
      });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
    }
  }

  try {
    await window.navigator.clipboard.writeText(link.value);
    status.value = 'copied';
    resetTimer = setTimeout(() => (status.value = 'idle'), 2500);
  } catch {
    // No clipboard over plain HTTP (e.g. a LAN address): show the link instead.
    status.value = 'manual';
  }
}

onBeforeUnmount(() => clearTimeout(resetTimer));
</script>

<template>
  <div class="invite">
    <button type="button" class="ui-btn-secondary invite-btn" @click="invite">
      {{ status === 'copied' ? t('party.inviteCopied') : t('party.invite') }}
    </button>
    <p class="sr-only" role="status">{{ status === 'copied' ? t('party.inviteCopied') : '' }}</p>
    <p v-if="status === 'manual'" class="invite-link">
      {{ t('party.inviteManual') }} <strong>{{ link }}</strong>
    </p>
  </div>
</template>

<style scoped>
.invite-btn {
  width: 100%;
}

.invite-link {
  margin-top: 0.5rem;
  font-size: 0.8rem;
  color: var(--color-muted);
  overflow-wrap: anywhere;
  user-select: text;
}

.invite-link strong {
  color: var(--color-foreground);
}
</style>
