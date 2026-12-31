import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createQrMatrix, qrPath } from '../src/composables/qrCode';

const digest = (matrix: boolean[][]) =>
  createHash('sha256')
    .update(matrix.map((row) => row.map(Number).join('')).join('\n'))
    .digest('hex');

describe('QR code', () => {
  // Each matrix was checked module by module against an independent encoder and
  // read back with an independent decoder.
  it.each([
    ['a', 21, '56bb324cb2e86a133cd29ca6f0f5d1cbd8846616406dea144628a3815cc19271'],
    [
      'https://play.example/party/ABC234',
      29,
      'b060c4836f9f4ed5ba9bd1c320b9b6cf9a65ea959a043feb1bd649e8f95fd81a',
    ],
    ['x'.repeat(106), 37, '28571cbdad17176449c375be5ff4484c96ab69a72384c1fbe30595e2a902a1f5'],
  ])('encodes %s', (text, size, expected) => {
    const matrix = createQrMatrix(text)!;
    expect(matrix).toHaveLength(size);
    expect(digest(matrix)).toBe(expected);
  });

  it('refuses text that does not fit', () => {
    expect(createQrMatrix('x'.repeat(107))).toBeNull();
    expect(createQrMatrix('ü'.repeat(54))).toBeNull(); // 108 bytes
  });

  it('draws one square per dark module', () => {
    expect(
      qrPath([
        [true, false],
        [false, true],
      ])
    ).toBe('M0 0h1v1h-1zM1 1h1v1h-1z');
  });
});
