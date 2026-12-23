// The books' spines as painted maps (`spineTex`): book cloth, one of four designs with its title in soft word bars, and the shade of a
// round back.
import { paint } from '@/core/render/three/geometry';
import { rnd, stream } from './seed';
import type { Texture } from './types';

type Pen = CanvasRenderingContext2D;
type Rand = () => number;

/** A spine map's size in texels: across the back, and up the book (its foot is the map's bottom). */
const W = 128,
  H = 1024;

/** A design's inks over the cloth (each book's own colour tints all of it): a blocked foil, a paler cloth, a darker one. */
const FOIL = 'rgba(255,246,222,0.62)',
  LIGHT = 'rgba(255,255,255,0.3)',
  DARK = 'rgba(0,0,0,0.24)',
  INK = 'rgba(0,0,0,0.5)';

/** The cloth: a pale ground, its specks (the shared stream, as before: the furniture after the books keeps its numbers) and a fine weave. */
function cloth(c: Pen, r: Rand): void {
  c.fillStyle = '#d2d2d2';
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {
    c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.07)';
    c.fillRect(rnd() * W, rnd() * H, 2, 4 + rnd() * 12);
  }
  for (let y = 0; y < H; y += 3) {
    c.fillStyle = `rgba(0,0,0,${(0.02 + r() * 0.05).toFixed(3)})`;
    c.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 3) {
    c.fillStyle = `rgba(255,255,255,${(0.02 + r() * 0.04).toFixed(3)})`;
    c.fillRect(x, 0, 1, H);
  }
}

/** A band across the spine from `y`, `t` tall (`[y, t]`). */
function band(c: Pen, [y, t]: readonly [number, number], col: string): void {
  c.fillStyle = col;
  c.fillRect(0, y, W, t);
}

/** A raised band or a blocked rule at `y`: a pale line with its shade under it. */
function rule(c: Pen, y: number, t: number): void {
  band(c, [y, t], FOIL);
  band(c, [y + t, Math.max(1, t / 2)], DARK);
}

/** Lines of a title across the spine from `y`: centred word bars of unequal width, `size` tall (letters would read as a barcode). */
function titleAcross(c: Pen, r: Rand, at: { y: number; lines: number; size: number; col: string }): void {
  c.fillStyle = at.col;
  for (let k = 0; k < at.lines; k++) {
    const wide = W * (0.34 + r() * 0.36);
    c.fillRect((W - wide) / 2, at.y + k * at.size * 1.9, wide, at.size);
  }
}

/** A title set along the spine from `y0` to `y1` in a line `size` wide about `x`: words of unequal length with a space between them. */
function titleAlong(c: Pen, r: Rand, at: { x: number; y0: number; y1: number; size: number; col: string }): void {
  c.fillStyle = at.col;
  for (let y = at.y0; y < at.y1;) {
    const word = Math.min(at.y1 - y, at.size * (1.6 + r() * 3.4));
    c.fillRect(at.x - at.size / 2, y, at.size, word);
    y += word + at.size * 0.7;
  }
}

/** The publisher's mark near the foot: a small blocked device. */
function mark(c: Pen, col: string): void {
  c.fillStyle = col;
  c.beginPath();
  c.arc(W / 2, H - 92, 15, 0, Math.PI * 2);
  c.fill();
  c.fillRect(W / 2 - 22, H - 62, 44, 5);
}

/** The four designs (`SPINES` in `books.ts`). */
const DESIGNS: ((c: Pen, r: Rand) => void)[] = [
  // a dark label with the title blocked across it, the author under it, a rule at the foot
  (c, r) => {
    band(c, [150, 330], DARK);
    rule(c, 150, 5);
    rule(c, 475, 5);
    titleAcross(c, r, { y: 200, lines: 4, size: 22, col: FOIL });
    titleAcross(c, r, { y: 400, lines: 2, size: 12, col: FOIL });
    rule(c, H - 110, 6);
    mark(c, FOIL);
  },
  // a bound classic: darker head and foot, raised bands, a light label with a dark title
  (c, r) => {
    band(c, [0, 120], DARK);
    band(c, [H - 130, 130], DARK);
    for (const y of [120, 250, 560, 700, H - 136]) {
      rule(c, y, 7);
    }
    band(c, [290, 240], LIGHT);
    titleAcross(c, r, { y: 325, lines: 3, size: 20, col: INK });
    titleAcross(c, r, { y: 460, lines: 2, size: 11, col: INK });
    titleAcross(c, r, { y: 610, lines: 2, size: 12, col: FOIL });
  },
  // plain cloth: a double rule at each end, the title set along the spine
  (c, r) => {
    for (const y of [70, 88, H - 96, H - 78]) {
      rule(c, y, 4);
    }
    titleAlong(c, r, { x: W / 2, y0: 170, y1: 610, size: 30, col: FOIL });
    titleAlong(c, r, { x: W / 2, y0: 690, y1: 860, size: 16, col: FOIL });
  },
  // a paperback: a long light title panel with dark type along it, a mark at its foot, the creases of a read spine
  (c, r) => {
    band(c, [90, 640], LIGHT);
    titleAlong(c, r, { x: W * 0.4, y0: 130, y1: 560, size: 28, col: INK });
    titleAlong(c, r, { x: W * 0.72, y0: 130, y1: 420, size: 13, col: INK });
    titleAlong(c, r, { x: W / 2, y0: 600, y1: 700, size: 14, col: INK });
    mark(c, LIGHT);
    for (let k = 0; k < 5; k++) {
      c.fillStyle = `rgba(255,255,255,${(0.1 + r() * 0.14).toFixed(3)})`;
      c.fillRect(W * (0.12 + r() * 0.76), 0, 1.5, H);
    }
  },
];

/** The shade of a round back and of use: darker into each joint with the boards, a soft light off its middle, rubbed dark at head and foot. */
function back(c: Pen): void {
  const across = c.createLinearGradient(0, 0, W, 0);
  across.addColorStop(0, 'rgba(0,0,0,0.5)');
  across.addColorStop(0.07, 'rgba(0,0,0,0.2)');
  across.addColorStop(0.3, 'rgba(0,0,0,0)');
  across.addColorStop(0.4, 'rgba(255,255,255,0.1)');
  across.addColorStop(0.55, 'rgba(0,0,0,0)');
  across.addColorStop(0.92, 'rgba(0,0,0,0.22)');
  across.addColorStop(1, 'rgba(0,0,0,0.5)');
  c.fillStyle = across;
  c.fillRect(0, 0, W, H);
  const up = c.createLinearGradient(0, 0, 0, H);
  up.addColorStop(0, 'rgba(0,0,0,0.3)');
  up.addColorStop(0.035, 'rgba(0,0,0,0)');
  up.addColorStop(0.965, 'rgba(0,0,0,0)');
  up.addColorStop(1, 'rgba(0,0,0,0.34)');
  c.fillStyle = up;
  c.fillRect(0, 0, W, H);
}

/**
 * A book's spine of design `kind`: a pale cloth ground (each book's own colour tints it), the design's bands, rules and label, and its title
 * as word bars (no letters: at a reading distance a title is a soft band, and drawn letter by letter it reads as a barcode). Four modern
 * designs: a dark label and a rule at the foot; a bound classic with raised bands and a light label; plain cloth with rules and a title along
 * it; a paperback (a long light title panel, a mark at its foot).
 */
export function spineTex(kind: number): Texture | null {
  return paint({ w: W, h: H }, (c) => {
    const r = stream(401 + kind * 37);
    cloth(c, r);
    DESIGNS[kind % DESIGNS.length]?.(c, r);
    back(c);
  });
}
