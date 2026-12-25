<script setup lang="ts">
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';
import { SCALE_MAX, SCALE_MIN, SCORE_BANDS } from '@shared/constants';

export interface Marker {
  id: string;
  name: string;
  value: number;
  isMine: boolean;
}

const props = defineProps<{
  left: string;
  right: string;
  /** Draws the scoring zones around this position. */
  target?: number | null;
  markers?: Marker[];
}>();
const { t } = useI18n();
/** With a model the track becomes a slider. */
const position = defineModel<number>();

/** Widest zone first, so the narrower ones are painted on top. */
const bands = computed(() => {
  const { target } = props;
  if (target === null || target === undefined) return [];
  return [...SCORE_BANDS].reverse().map(({ maxDistance, points }) => ({
    points,
    style: { left: `${target - maxDistance - 0.5}%`, width: `${maxDistance * 2 + 1}%` },
  }));
});

/** Markers close to each other go into separate rows. */
const MIN_GAP = 11;
const placed = computed(() => {
  const lastInLane: number[] = [];
  return [...(props.markers ?? [])]
    .sort((a, b) => a.value - b.value)
    .map((marker) => {
      let lane = lastInLane.findIndex((value) => marker.value - value >= MIN_GAP);
      if (lane === -1) lane = lastInLane.length;
      lastInLane[lane] = marker.value;
      return { ...marker, lane };
    });
});
const lanes = computed(() => Math.max(0, ...placed.value.map((marker) => marker.lane + 1)));
const valueText = computed(() =>
  t('peilung.scale.position', { value: position.value ?? 0, left: props.left, right: props.right })
);
</script>
<template>
  <div class="scale" data-testid="peilung-scale">
    <div class="poles">
      <span class="pole"><span class="arrow" aria-hidden="true">← </span>{{ left }}</span>
      <span class="pole pole--right"
        >{{ right }}<span class="arrow" aria-hidden="true"> →</span></span
      >
    </div>
    <div class="lane-area">
      <div class="track">
        <div class="zones" aria-hidden="true">
          <div
            v-for="band in bands"
            :key="band.points"
            class="band"
            :class="`band--${band.points}`"
            :style="band.style"
          />
        </div>
        <span class="middle" aria-hidden="true" />
      </div>
      <span
        v-if="target !== null && target !== undefined"
        class="needle"
        :style="{ left: `${target}%` }"
        aria-hidden="true"
        data-testid="peilung-target"
      />
      <input
        v-if="position !== undefined"
        v-model.number="position"
        class="slider"
        type="range"
        :min="SCALE_MIN"
        :max="SCALE_MAX"
        step="1"
        :aria-label="t('peilung.scale.label', { left, right })"
        :aria-valuetext="valueText"
        data-testid="peilung-slider"
      />
      <ul
        v-if="placed.length"
        class="markers"
        :style="{ height: `${lanes * 2.125}rem` }"
        aria-hidden="true"
      >
        <li
          v-for="marker in placed"
          :key="marker.id"
          class="marker"
          :class="{ 'marker--mine': marker.isMine }"
          :style="{ left: `${marker.value}%`, top: `${marker.lane * 2.125}rem` }"
        >
          {{ marker.name.slice(0, 2) }}
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.poles {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 0.625rem;
  font-size: clamp(1rem, 4.5vw, 1.375rem);
  font-weight: 700;
  line-height: 1.2;
}
.pole {
  flex: 1 1 0;
  min-width: 0;
  overflow-wrap: anywhere;
  hyphens: auto;
}
.pole--right {
  text-align: right;
}
@media (max-width: 30rem) {
  .arrow {
    display: none;
  }
}
/* The thumb is 28px wide and its centre must reach both ends of the track. */
.lane-area {
  position: relative;
  margin-inline: 14px;
}
.track {
  position: relative;
  height: 4rem;
  margin-inline: -14px;
  border: 1px solid var(--color-border-strong);
  border-radius: var(--radius-lg, 0.75rem);
  background: linear-gradient(90deg, #1e293b, #334155 50%, #475569);
  overflow: hidden;
}
.zones {
  position: absolute;
  inset: 0 14px;
}
.band {
  position: absolute;
  top: 0;
  bottom: 0;
}
.band--1 {
  background: #1d4ed8;
}
.band--2 {
  background: #2563eb;
}
.band--3 {
  background: #60a5fa;
}
.band--4 {
  background: #dbeafe;
}
.middle {
  position: absolute;
  bottom: 0;
  left: 50%;
  width: 2px;
  height: 0.75rem;
  margin-left: -1px;
  background: rgba(255, 255, 255, 0.4);
}
.needle {
  position: absolute;
  top: -0.375rem;
  width: 4px;
  height: 4.75rem;
  margin-left: -2px;
  border-radius: 2px;
  background: var(--color-foreground);
  box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.6);
  animation: appear 0.4s ease-out 0.9s backwards;
}
.slider {
  position: absolute;
  top: 0;
  left: -14px;
  width: calc(100% + 28px);
  height: 4rem;
  margin: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
  /* Sideways drags move the thumb, vertical ones still scroll the page. */
  touch-action: pan-y;
}
.slider::-webkit-slider-thumb {
  appearance: none;
  width: 28px;
  height: 4.75rem;
  border: 3px solid #0b1220;
  border-radius: 14px;
  background: var(--color-peilung);
}
.slider::-moz-range-thumb {
  box-sizing: border-box;
  width: 28px;
  height: 4.75rem;
  border: 3px solid #0b1220;
  border-radius: 14px;
  background: var(--color-peilung);
}
.slider:focus-visible {
  outline: 2px solid var(--color-peilung);
  outline-offset: 6px;
  border-radius: var(--radius-lg, 0.75rem);
}
.markers {
  position: relative;
  margin-top: 0.75rem;
}
.marker {
  position: absolute;
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  margin-left: -1rem;
  border: 2px solid var(--color-border-strong);
  border-radius: 999px;
  background: var(--color-elevated);
  font-size: 0.75rem;
  font-weight: 700;
}
.marker--mine {
  border-color: var(--color-peilung);
  background: var(--color-peilung);
  color: #0b1220;
}
@keyframes appear {
  from {
    opacity: 0;
    transform: translateY(-1rem);
  }
}
@media (prefers-reduced-motion: reduce) {
  .needle {
    animation: none;
  }
}
</style>
