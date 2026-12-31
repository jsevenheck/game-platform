<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import { useI18n } from 'vue-i18n';
import { buildInviteLink } from '../composables/inviteLink';
import { createQrMatrix, qrPath } from '../composables/qrCode';
import { useModalDialog } from '../composables/useModalDialog';

const props = defineProps<{ inviteCode: string }>();
const { t } = useI18n();

const status = ref<'idle' | 'copied' | 'manual'>('idle');
const link = computed(() => buildInviteLink(window.location.origin, props.inviteCode));
let resetTimer: ReturnType<typeof setTimeout> | undefined;

// Null for an origin too long to encode; the QR button is hidden then.
const qr = computed(() => {
  const matrix = createQrMatrix(link.value);
  if (!matrix) return null;
  const QUIET_ZONE = 4;
  const size = matrix.length + 2 * QUIET_ZONE;
  return { path: qrPath(matrix), viewBox: `${-QUIET_ZONE} ${-QUIET_ZONE} ${size} ${size}` };
});
const qrOpen = ref(false);
const qrDialogRef = ref<HTMLElement | null>(null);
useModalDialog(qrDialogRef, { onEscape: () => (qrOpen.value = false) });

async function invite(): Promise<void> {
  clearTimeout(resetTimer);
  status.value = 'idle';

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
    <div class="invite-actions">
      <button type="button" class="ui-btn-secondary invite-btn" @click="invite">
        {{ status === 'copied' ? t('party.inviteCopied') : t('party.invite') }}
      </button>
      <button
        v-if="qr"
        type="button"
        class="ui-btn-secondary"
        aria-haspopup="dialog"
        data-testid="invite-qr-open"
        @click="qrOpen = true"
      >
        {{ t('party.qrCode') }}
      </button>
    </div>
    <p class="sr-only" role="status">{{ status === 'copied' ? t('party.inviteCopied') : '' }}</p>
    <p v-if="status === 'manual'" class="invite-link">
      {{ t('party.inviteManual') }} <strong>{{ link }}</strong>
    </p>
    <Teleport to="body">
      <Transition name="fade">
        <div v-if="qrOpen && qr" class="ui-overlay" @click.self="qrOpen = false">
          <div
            ref="qrDialogRef"
            class="ui-dialog invite-qr-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="invite-qr-title"
            data-testid="invite-qr-dialog"
          >
            <h2 id="invite-qr-title" class="invite-qr-title" tabindex="-1" data-autofocus>
              {{ t('party.qrTitle') }}
            </h2>
            <svg
              class="invite-qr"
              :viewBox="qr.viewBox"
              role="img"
              :aria-label="t('party.qrImage', { code: inviteCode })"
              shape-rendering="crispEdges"
            >
              <path :d="qr.path" />
            </svg>
            <p class="invite-qr-code">{{ inviteCode }}</p>
            <button
              class="ui-btn-primary"
              type="button"
              data-testid="invite-qr-close"
              @click="qrOpen = false"
            >
              {{ t('party.qrClose') }}
            </button>
          </div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style scoped>
.invite-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.invite-btn {
  flex: 1 1 auto;
}

.invite-qr-dialog {
  padding: min(2rem, 32px) min(1.5rem, 24px);
}

.invite-qr-title {
  margin-bottom: 1rem;
  font-size: 1.25rem;
  font-weight: 700;
  outline: none;
}

/* Dark on white whatever the theme: many scanners cannot read inverted codes. */
.invite-qr {
  display: block;
  width: min(100%, 16rem, 55dvh);
  margin: 0 auto;
  border-radius: var(--radius-md);
  background: #fff;
  fill: #000;
}

.invite-qr-code {
  margin: 0.75rem 0 1.25rem;
  font-family: 'JetBrains Mono', monospace;
  font-size: min(1.5rem, 9vw); /* the code stays on one line with enlarged text */
  font-weight: 700;
  letter-spacing: 0.18em;
  color: var(--color-accent);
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
