/**
 * Minimal zero-dependency QR Code matrix generator (ISO/IEC 18004).
 * Byte mode, Error Correction Level L, Versions 1–8 (supports URLs up to 192 UTF-8 bytes).
 */

interface VersionSpec {
  size: number;
  dataCodewords: number;
  ecPerBlock: number;
  blocks: number;
  align: number[];
}

// Level L specs for Versions 1..8
const SPECS: Record<number, VersionSpec> = {
  1: { size: 21, dataCodewords: 19, ecPerBlock: 7, blocks: 1, align: [] },
  2: { size: 25, dataCodewords: 34, ecPerBlock: 10, blocks: 1, align: [6, 18] },
  3: { size: 29, dataCodewords: 55, ecPerBlock: 15, blocks: 1, align: [6, 22] },
  4: { size: 33, dataCodewords: 80, ecPerBlock: 20, blocks: 1, align: [6, 26] },
  5: { size: 37, dataCodewords: 108, ecPerBlock: 26, blocks: 1, align: [6, 30] },
  6: { size: 41, dataCodewords: 136, ecPerBlock: 18, blocks: 2, align: [6, 34] },
  7: { size: 45, dataCodewords: 156, ecPerBlock: 20, blocks: 2, align: [6, 22, 38] },
  8: { size: 49, dataCodewords: 194, ecPerBlock: 24, blocks: 2, align: [6, 24, 42] },
};

// GF(256) exp/log tables with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGenerator(ecLen);
  const res = new Array<number>(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    for (let i = 0; i < ecLen; i++) {
      res[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return res;
}

function encodeData(bytes: Uint8Array, spec: VersionSpec): number[] {
  const bits: number[] = [];
  const push = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  // Mode indicator: Byte (0100)
  push(0b0100, 4);
  // Character count indicator (8 bits for versions 1–9 in byte mode)
  push(bytes.length, 8);
  for (const b of bytes) push(b, 8);
  const maxBits = spec.dataCodewords * 8;
  // Terminator (up to 4 zeros)
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  // Byte alignment
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    codewords.push(val);
  }
  const pads = [0xec, 0x11];
  let pi = 0;
  while (codewords.length < spec.dataCodewords) {
    codewords.push(pads[pi % 2]);
    pi++;
  }

  // Split into blocks and compute RS ECC
  const blockSize = Math.floor(spec.dataCodewords / spec.blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let offset = 0;
  for (let b = 0; b < spec.blocks; b++) {
    const chunk = codewords.slice(offset, offset + blockSize);
    offset += blockSize;
    dataBlocks.push(chunk);
    ecBlocks.push(rsRemainder(chunk, spec.ecPerBlock));
  }

  const out: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) out.push(ecBlocks[b][i]);
  }
  return out;
}

// BCH(15,5) format info for Level L (01) + mask 0..7, XOR 0x5412
function formatBits(mask: number): number {
  const data = (0b01 << 3) | mask; // Level L = 01
  let d = data << 10;
  const g = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((d >> i) & 1) d ^= g << (i - 10);
  }
  return ((data << 10) | d) ^ 0x5412;
}

// BCH(18,6) version info for version >= 7
function versionBits(ver: number): number {
  let d = ver << 12;
  const g = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((d >> i) & 1) d ^= g << (i - 12);
  }
  return (ver << 12) | d;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let ver = 1;
  while (ver <= 8 && bytes.length + 2 > SPECS[ver].dataCodewords) ver++;
  if (ver > 8) throw new Error("QR payload too long");

  const spec = SPECS[ver];
  const size = spec.size;
  const codewords = encodeData(bytes, spec);

  const modules: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = val;
    reserved[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = r0 + r;
        const cc = c0 + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inOuter &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFn(rr, cc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const pts = spec.align;
  for (const r of pts) {
    for (const c of pts) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    if (!reserved[6][i]) setFn(6, i, i % 2 === 0);
    if (!reserved[i][6]) setFn(i, 6, i % 2 === 0);
  }

  // Dark module
  setFn(size - 8, 8, true);

  // Reserve format info cells
  for (let i = 0; i < 9; i++) {
    if (!reserved[8][i]) setFn(8, i, false);
    if (!reserved[i][8]) setFn(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!reserved[8][size - 1 - i]) setFn(8, size - 1 - i, false);
    if (!reserved[size - 1 - i][8]) setFn(size - 1 - i, 8, false);
  }

  // Version info (for v >= 7)
  if (ver >= 7) {
    const vb = versionBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = ((vb >> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Place data bits in zig-zag order
  const allBits: boolean[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) allBits.push(((cw >> i) & 1) === 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const row = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (!reserved[row][c]) {
          modules[row][c] = bitIdx < allBits.length ? allBits[bitIdx++] : false;
        }
      }
    }
    upward = !upward;
  }

  // Apply mask 0: (row + col) % 2 === 0 (clean & universally scannable)
  const mask = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!reserved[r][c] && (r + c) % 2 === 0) {
        modules[r][c] = !modules[r][c];
      }
    }
  }

  // Write format info for mask 0
  const fb = formatBits(mask);
  for (let i = 0; i <= 5; i++) modules[8][i] = ((fb >> (14 - i)) & 1) === 1;
  modules[8][7] = ((fb >> 8) & 1) === 1;
  modules[8][8] = ((fb >> 7) & 1) === 1;
  modules[7][8] = ((fb >> 6) & 1) === 1;
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((fb >> (14 - i)) & 1) === 1;

  for (let i = 0; i <= 7; i++) modules[size - 1 - i][8] = ((fb >> (14 - i)) & 1) === 1;
  for (let i = 8; i < 15; i++) modules[8][size - 15 + i] = ((fb >> (14 - i)) & 1) === 1;
  modules[size - 8][8] = true;

  return modules;
}

/** Build an SVG path string (quiet zone = 4 modules) for crisp scalable vector rendering */
export function qrMatrixToSvgPath(matrix: boolean[][], quiet = 4): { viewBox: string; d: string } {
  const n = matrix.length;
  const total = n + quiet * 2;
  const parts: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        parts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
  }
  return { viewBox: `0 0 ${total} ${total}`, d: parts.join("") };
}
