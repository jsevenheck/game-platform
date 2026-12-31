/**
 * Minimal QR encoder for short links: byte mode, error correction level L,
 * versions 1-5 (up to 106 bytes). Those versions use one error-correction
 * block and need no version information, which keeps this small enough to not
 * warrant a dependency.
 */

/** Data and error-correction codewords per version at level L. */
const CAPACITY = [
  { data: 19, ecc: 7 },
  { data: 34, ecc: 10 },
  { data: 55, ecc: 15 },
  { data: 80, ecc: 20 },
  { data: 108, ecc: 26 },
] as const;

const MASKS: ReadonlyArray<(row: number, col: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

/** Multiply in GF(256) with the QR polynomial 0x11d. */
function gfMultiply(a: number, b: number): number {
  let result = 0;
  for (let bit = 7; bit >= 0; bit--) {
    result = (result << 1) ^ ((result >>> 7) * 0x11d);
    if ((b >>> bit) & 1) result ^= a;
  }
  return result;
}

/** Reed-Solomon error-correction codewords for one block. */
function errorCorrection(data: readonly number[], degree: number): number[] {
  const generator = Array<number>(degree).fill(0);
  generator[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      generator[j] = gfMultiply(generator[j]!, root) ^ (generator[j + 1] ?? 0);
    }
    root = gfMultiply(root, 2);
  }

  const remainder = Array<number>(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ remainder.shift()!;
    remainder.push(0);
    generator.forEach((coefficient, i) => {
      remainder[i]! ^= gfMultiply(coefficient, factor);
    });
  }
  return remainder;
}

function encodeData(bytes: Uint8Array, capacity: number): number[] {
  // Mode 0100 and an 8-bit length, so the payload is shifted by four bits.
  const nibbles = [4, bytes.length >>> 4, bytes.length & 15];
  for (const byte of bytes) nibbles.push(byte >>> 4, byte & 15);
  nibbles.push(0); // terminator
  const codewords: number[] = [];
  for (let i = 0; i < nibbles.length; i += 2) {
    codewords.push((nibbles[i]! << 4) | nibbles[i + 1]!);
  }
  for (let pad = 0xec; codewords.length < capacity; pad ^= 0xec ^ 0x11) codewords.push(pad);
  return codewords;
}

/** The 15 format bits for level L and a mask, BCH-protected. */
function formatBits(mask: number): number {
  const data = (1 << 3) | mask;
  let remainder = data;
  for (let i = 0; i < 10; i++) remainder = (remainder << 1) ^ ((remainder >>> 9) * 0x537);
  return ((data << 10) | remainder) ^ 0x5412;
}

/** Readability penalty from the QR standard; the mask with the lowest one wins. */
function penalty(modules: readonly boolean[][]): number {
  const size = modules.length;
  const columns = modules.map((_, c) => modules.map((row) => row[c]!));
  let score = 0;
  let dark = 0;

  for (const line of [...modules, ...columns]) {
    const bits = line.map((on) => (on ? '1' : '0')).join('');
    for (const [run] of bits.matchAll(/0{5,}|1{5,}/g)) score += run.length - 2;
    score += 40 * [...bits.matchAll(/(?=10111010000|00001011101)/g)].length;
  }
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const on = modules[r]![c]!;
      if (on) dark++;
      if (
        r + 1 < size &&
        c + 1 < size &&
        modules[r]![c + 1] === on &&
        modules[r + 1]![c] === on &&
        modules[r + 1]![c + 1] === on
      ) {
        score += 3;
      }
    }
  }
  return score + 10 * Math.floor(Math.abs((dark * 100) / (size * size) - 50) / 5);
}

/** Dark modules of the QR code for `text` (without quiet zone), or `null` if it is too long. */
export function createQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text);
  const index = CAPACITY.findIndex(({ data }) => bytes.length + 2 <= data);
  if (index < 0) return null;
  const { data: dataSize, ecc } = CAPACITY[index]!;
  const size = 21 + 4 * index;

  const data = encodeData(bytes, dataSize);
  const codewords = [...data, ...errorCorrection(data, ecc)];

  const modules = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved = modules.map((row) => [...row]);
  const set = (row: number, col: number, on: boolean) => {
    if (row < 0 || col < 0 || row >= size || col >= size) return;
    modules[row]![col] = on;
    reserved[row]![col] = true;
  };

  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [row, col] of [
    [3, 3],
    [3, size - 4],
    [size - 4, 3],
  ] as const) {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const ring = Math.max(Math.abs(dr), Math.abs(dc));
        set(row + dr, col + dc, ring !== 2 && ring !== 4);
      }
    }
  }
  if (index > 0) {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        set(size - 7 + dr, size - 7 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
      }
    }
  }

  const drawFormat = (mask: number) => {
    const bits = formatBits(mask);
    for (let i = 0; i < 15; i++) {
      const on = ((bits >>> i) & 1) === 1;
      // First copy around the top-left finder, skipping the timing patterns.
      if (i < 8) set(i < 6 ? i : i + 1, 8, on);
      else set(8, i === 8 ? 7 : 14 - i, on);
      // Second copy next to the other two finders.
      if (i < 8) set(8, size - 1 - i, on);
      else set(size - 15 + i, 8, on);
    }
    set(size - 8, 8, true);
  };
  drawFormat(0); // reserves the area before the data is placed

  let bit = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // vertical timing pattern
    const upward = ((right + 1) & 2) === 0;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (const col of [right, right - 1]) {
        if (reserved[row]![col]) continue;
        const codeword = codewords[bit >>> 3] ?? 0; // the last few modules stay light
        modules[row]![col] = ((codeword >>> (7 - (bit & 7))) & 1) === 1;
        bit++;
      }
    }
  }

  const applyMask = (mask: number) => {
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!reserved[r]![c] && MASKS[mask]!(r, c)) modules[r]![c] = !modules[r]![c];
      }
    }
  };
  let best = 0;
  let lowest = Infinity;
  for (let mask = 0; mask < MASKS.length; mask++) {
    drawFormat(mask);
    applyMask(mask);
    const score = penalty(modules);
    applyMask(mask); // undo
    if (score < lowest) {
      best = mask;
      lowest = score;
    }
  }
  drawFormat(best);
  applyMask(best);
  return modules;
}

/** SVG path drawing every dark module as a unit square. */
export function qrPath(matrix: readonly boolean[][]): string {
  return matrix.flatMap((row, r) => row.map((on, c) => (on ? `M${c} ${r}h1v1h-1z` : ''))).join('');
}
