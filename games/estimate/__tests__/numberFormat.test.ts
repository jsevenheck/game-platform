import { createNumberFormat } from '../ui-vue/src/lib/numberFormat';

describe('createNumberFormat', () => {
  it('keeps years ungrouped and groups larger numbers per locale', () => {
    expect(createNumberFormat('de').format(1945)).toBe('1945');
    expect(createNumberFormat('en').format(1945)).toBe('1945');
    expect(createNumberFormat('de').format(12345.5)).toBe('12.345,5');
    expect(createNumberFormat('en').format(12345.5)).toBe('12,345.5');
  });
});
