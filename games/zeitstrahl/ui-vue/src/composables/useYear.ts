import { useI18n } from 'vue-i18n';

/** Formats years; negative ones are before Christ. */
export function useYear() {
  const { t } = useI18n();
  const formatYear = (year: number) =>
    year < 0 ? t('zeitstrahl.yearBc', { year: -year }) : String(year);

  /** Names a gap by its neighbours, e.g. “1821 – 1889” or “before 1821”. */
  function gapLabel(timeline: readonly { year: number }[], gap: number): string {
    const before = timeline[gap - 1];
    const after = timeline[gap];
    if (!before) return t('zeitstrahl.gap.before', { year: formatYear(after!.year) });
    if (!after) return t('zeitstrahl.gap.after', { year: formatYear(before.year) });
    return t('zeitstrahl.gap.between', {
      from: formatYear(before.year),
      to: formatYear(after.year),
    });
  }
  return { formatYear, gapLabel };
}
