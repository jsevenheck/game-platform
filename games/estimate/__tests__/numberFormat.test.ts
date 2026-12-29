import { createNumberFormat, parseNumber } from '../ui-vue/src/lib/numberFormat';

describe('createNumberFormat', () => {
  it('keeps years ungrouped and groups larger numbers per locale', () => {
    expect(createNumberFormat('de').format(1945)).toBe('1945');
    expect(createNumberFormat('en').format(1945)).toBe('1945');
    expect(createNumberFormat('de').format(12345.5)).toBe('12.345,5');
    expect(createNumberFormat('en').format(12345.5)).toBe('12,345.5');
  });
});

describe('parseNumber', () => {
  it.each([
    ['de', '300.000', 300000],
    ['de', '1.234.567,5', 1234567.5],
    ['de', '1,5', 1.5],
    ['de', '1.5', 1.5],
    ['de', '0.125', 0.125],
    ['en', '300,000', 300000],
    ['en', '1,234.5', 1234.5],
    ['en', '1.5', 1.5],
    ['en', '1,5', 1.5],
    ['de', ' -273 ', -273],
    ['en', '−40', -40],
    ['de', '40 075', 40075],
    ['de', '1989', 1989],
  ])('reads %s "%s"', (locale, text, expected) => expect(parseNumber(text, locale)).toBe(expected));

  it.each(['', '-', 'abc', '1e3', '0x10', '1.2.3', '1,2,3', '--5', 'Infinity'])(
    'rejects "%s"',
    (text) => expect(parseNumber(text, 'de')).toBeNaN()
  );
});
