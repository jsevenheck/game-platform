/**
 * Number format for guesses and solutions. Four-digit numbers stay ungrouped
 * (`min2`), because many answers are years: "1945", not "1,945".
 */
export function createNumberFormat(locale: string): Intl.NumberFormat {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 6,
    // Supported by browsers, but typed only from lib "ES2023" on.
    useGrouping: 'min2' as unknown as boolean,
  });
}

/**
 * Reads a typed number. A separator followed by exactly three digits counts as
 * the locale's thousands separator, so "300.000" is not taken for 300 in German.
 * Returns NaN for anything that is not a number.
 */
export function parseNumber(text: string, locale: string): number {
  const group = locale.startsWith('de') ? '\\.' : ',';
  const compact = text.replace(/\s/gu, '').replace(/[−–]/gu, '-');
  const grouped = new RegExp(`^[+-]?[1-9]\\d{0,2}(?:${group}\\d{3})+(?:[.,]\\d+)?$`, 'u');
  const plain = grouped.test(compact)
    ? compact.replace(new RegExp(`${group}(?=\\d{3}(?:\\D|$))`, 'gu'), '')
    : compact;
  const normalized = plain.replace(',', '.');
  return /^[+-]?(?:\d+\.?\d*|\.\d+)$/u.test(normalized) ? Number(normalized) : NaN;
}
