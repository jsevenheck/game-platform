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
