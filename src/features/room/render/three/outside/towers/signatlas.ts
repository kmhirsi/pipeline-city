// The signs' print (`shaderSign.ts` reads it): one picture painted once at start-up, each brand (`signbrands.ts`) in three shapes: a wide
// row for a long board (its mark, then its word), a block for a billboard (mark, word and small print), a stack for a blade (its letters
// one over the other). Red is the ink, green the second ink (the small print and the rules). Its mipmaps keep the print still far off.
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace } from 'three';
import type * as threeTypes from 'three';
import { anisotropy, shareTex } from '@/core/render/three/geometry';
import { BRANDS } from './signbrands';

type Texture = threeTypes.Texture;
type Brand = (typeof BRANDS)[number];
type Ctx = CanvasRenderingContext2D;
/** A box on the picture (px). */
type Box = readonly [x: number, y: number, w: number, h: number];
/** A square on it: its corner and its side (px). */
type Sq = readonly [x: number, y: number, s: number];

/**
 * The picture's side (px), for twenty-four brands. Its rows: the wide cells (512 by 128, four across), the blocks (384 by 192, five across:
 * drawn at 512 by 256, times `BLOCK_K`), the stacks (80 by 320, all in a row: drawn at 128 by 512, times `STACK_K`). `shaderSign.ts` reads the same.
 */
const SIZE = 2048,
  WIDE: Box = [0, 0, 512, 128],
  BLOCK: Box = [0, 768, 384, 192],
  STACK: Box = [0, 1728, 80, 320],
  BLOCK_K = 0.75,
  STACK_K = 0.625;
const INK = '#ff0000',
  SECOND = '#00ff00';

/** The fonts: weight and style, family, and the letters' gap (of the size). */
const FONTS: readonly (readonly [string, string, number])[] = [
  ['900', '"Arial Black", Arial, sans-serif', 0],
  ['400', 'Impact, "Arial Narrow", sans-serif', 0.05],
  ['italic 700', 'Georgia, "Times New Roman", serif', 0],
  ['700', 'Bahnschrift, "Trebuchet MS", sans-serif', 0.08],
  ['300', '"Segoe UI", "Helvetica Neue", sans-serif', 0.24],
  ['italic 900', '"Arial Black", Arial, sans-serif', 0],
];

/** A word fitted into a box, in the middle of it, in the font f. */
function word(c: Ctx, [text, f]: readonly [string, number], [x, y, w, h]: Box): void {
  const [weight, family, gap] = FONTS[f] ?? ['700', 'sans-serif', 0];
  let px = h,
    m = c.measureText(text);
  for (let pass = 0; pass < 3; pass++) {
    c.font = `${weight} ${px}px ${family}`;
    c.letterSpacing = `${gap * px}px`;
    m = c.measureText(text);
    const tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight - gap * px,
      th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    if (pass < 2) {
      px *= Math.min(w / Math.max(tw, 1), h / Math.max(th, 1));
    }
  }
  const tw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight - gap * px,
    th = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  c.textAlign = 'left';
  c.textBaseline = 'alphabetic';
  c.fillText(text, x + (w - tw) / 2 + m.actualBoundingBoxLeft, y + (h - th) / 2 + m.actualBoundingBoxAscent);
  c.letterSpacing = '0px';
}

/** A closed shape through points (0 to 1 each) in a square of side s at (x, y). */
function poly(c: Ctx, [x, y, s]: Sq, pts: readonly (readonly [number, number])[]): void {
  c.beginPath();
  for (const [u, v] of pts) {
    c.lineTo(x + u * s, y + v * s);
  }
  c.closePath();
  c.fill();
}

/** The marks, each a plain shape in a square of side s at (x, y): a ring round a dot, a peak, three rising bars, a diamond in a diamond, two chevrons, a rising sun, a hexagon, four tiles. */
const MARKS: readonly ((c: Ctx, at: Sq) => void)[] = [
  (c, [x, y, s]) => {
    c.lineWidth = s * 0.14;
    c.beginPath();
    c.arc(x + s / 2, y + s / 2, s * 0.4, 0, Math.PI * 2);
    c.stroke();
    c.beginPath();
    c.arc(x + s / 2, y + s / 2, s * 0.15, 0, Math.PI * 2);
    c.fill();
  },
  (c, [x, y, s]) => {
    poly(
      c,
      [x, y, s],
      [
        [0.5, 0.06],
        [0.97, 0.92],
        [0.7, 0.92],
        [0.5, 0.52],
        [0.3, 0.92],
        [0.03, 0.92],
      ],
    );
  },
  (c, [x, y, s]) => {
    for (const [k, top] of [0.62, 0.36, 0.08].entries()) {
      c.fillRect(x + s * (0.08 + 0.3 * k), y + s * top, s * 0.22, s * (0.92 - top));
    }
  },
  (c, [x, y, s]) => {
    c.lineWidth = s * 0.1;
    c.beginPath();
    for (const [u, v] of [
      [0.5, 0.06],
      [0.94, 0.5],
      [0.5, 0.94],
      [0.06, 0.5],
    ] as const) {
      c.lineTo(x + u * s, y + v * s);
    }
    c.closePath();
    c.stroke();
    poly(
      c,
      [x, y, s],
      [
        [0.5, 0.3],
        [0.7, 0.5],
        [0.5, 0.7],
        [0.3, 0.5],
      ],
    );
  },
  (c, [x, y, s]) => {
    for (const d of [0, 0.36]) {
      poly(
        c,
        [x, y, s],
        [
          [0.08 + d, 0.1],
          [0.3 + d, 0.1],
          [0.58 + d, 0.5],
          [0.3 + d, 0.9],
          [0.08 + d, 0.9],
          [0.36 + d, 0.5],
        ],
      );
    }
  },
  (c, [x, y, s]) => {
    c.beginPath();
    c.arc(x + s / 2, y + s * 0.62, s * 0.42, Math.PI, 0);
    c.fill();
    c.fillRect(x + s * 0.04, y + s * 0.72, s * 0.92, s * 0.1);
  },
  (c, [x, y, s]) => {
    c.lineWidth = s * 0.16;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      c.lineTo(x + s * (0.5 + 0.4 * Math.cos((k * Math.PI) / 3)), y + s * (0.5 + 0.4 * Math.sin((k * Math.PI) / 3)));
    }
    c.closePath();
    c.stroke();
  },
  (c, [x, y, s]) => {
    for (const [u, v, k] of [
      [0.06, 0.06, 0.4],
      [0.54, 0.06, 0.4],
      [0.06, 0.54, 0.4],
      [0.62, 0.62, 0.24],
    ] as const) {
      c.fillRect(x + s * u, y + s * v, s * k, s * k);
    }
  },
];

function mark(c: Ctx, k: number, at: Sq): void {
  MARKS[k % MARKS.length]?.(c, at);
}

/** A brand's wide row at (x, y): its mark, then its word. */
function wide(c: Ctx, b: Brand, [x, y]: readonly [number, number]): void {
  mark(c, b.mark, [x + 22, y + 24, 80]);
  word(c, [b.name, b.font], [x + 126, y + 26, 362, 76]);
}

/** A brand's block at (x, y): its mark over its word, or beside it over a rule; its small print under them in the second ink. */
function block(c: Ctx, b: Brand, { x, y, i }: { x: number; y: number; i: number }): void {
  if (i % 2 === 0) {
    mark(c, b.mark, [x + 211, y + 22, 90]);
    word(c, [b.name, b.font], [x + 56, y + 128, 400, 64]);
  } else {
    mark(c, b.mark, [x + 34, y + 44, 104]);
    word(c, [b.name, b.font], [x + 164, y + 52, 316, 88]);
    c.fillStyle = SECOND;
    c.fillRect(x + 34, y + 172, 444, 5);
  }
  c.fillStyle = SECOND;
  word(c, [b.tag, 3], [x + 96, y + 208, 320, 22]);
  c.fillStyle = INK;
}

/** A brand's stack at (x, y): its mark, then its letters one over the other. */
function stack(c: Ctx, b: Brand, [x, y]: readonly [number, number]): void {
  const letters = b.name.split('').filter((l) => l !== ' '),
    step = 376 / letters.length;
  mark(c, b.mark, [x + 26, y + 22, 76]);
  for (const [k, l] of letters.entries()) {
    word(c, [l, b.font], [x + 20, y + 122 + k * step + step * 0.1, 88, step * 0.8]);
  }
}

/** The whole picture, at the scale k of its size. */
function draw(c: Ctx, k: number): void {
  c.setTransform(k, 0, 0, k, 0, 0);
  c.fillStyle = '#000000';
  c.fillRect(0, 0, SIZE, SIZE);
  c.fillStyle = INK;
  c.strokeStyle = INK;
  c.lineJoin = 'miter';
  for (const [i, b] of BRANDS.entries()) {
    wide(c, b, [WIDE[0] + (i % 4) * WIDE[2], WIDE[1] + Math.floor(i / 4) * WIDE[3]]);
    const bx = BLOCK[0] + (i % 5) * BLOCK[2],
      by = BLOCK[1] + Math.floor(i / 5) * BLOCK[3];
    c.setTransform(k * BLOCK_K, 0, 0, k * BLOCK_K, k * bx, k * by);
    block(c, b, { x: 0, y: 0, i });
    c.setTransform(k * STACK_K, 0, 0, k * STACK_K, k * (STACK[0] + i * STACK[2]), k * STACK[1]);
    stack(c, b, [0, 0]);
    c.setTransform(k, 0, 0, k, 0, 0);
  }
}

const atlases = new Map<number, Texture | null>();

/** The picture painted at 1/k of its size. None where there is no canvas (a test). */
function paint(k: number): Texture | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const cv = document.createElement('canvas');
  cv.width = SIZE / k;
  cv.height = SIZE / k;
  const c = cv.getContext('2d');
  if (!c) {
    return null;
  }
  draw(c, 1 / k);
  const t = new CanvasTexture(cv);
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = anisotropy();
  return shareTex(t);
}

/** The signs' print: painted once, kept for every view. `small`: at half its size (Low's: a quarter of the memory, the same brands). */
export function signAtlas(small = false): Texture | null {
  const k = small ? 2 : 1;
  let t = atlases.get(k);
  if (t === undefined) {
    t = paint(k);
    atlases.set(k, t);
  }
  return t;
}
