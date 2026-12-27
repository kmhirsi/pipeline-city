// What the symbols of the helper modules' dies are drawn with and what their live layer says (tagsymbols.ts, fpusymbols.ts): the CPU die's tools and a few
// shapes both dies repeat.

import type { Graphics } from 'pixi.js';
import type { Rect } from '@/features/cpu/render/core/cpuplan';
import * as blockart from '@/features/cpu/render/die/blockart';
import type * as blockkit from '@/features/cpu/render/die/blockkit';

/** A colour of the theme. */
export type Key = 'alu' | 'mul' | 'ld' | 'st' | 'br' | 'bad' | 'mute';

/** What a die shows now: parts to light, and texts in their boxes. */
export interface Live {
  lit: { rect: Rect; color: Key; a: number }[];
  texts: { rect: Rect; text: string; fit?: number; cap?: number }[];
}

/** One symbol being drawn in its area. */
export interface Pen {
  a: Rect;
  /** A label in the middle of a rect, and one that starts at a point. */
  mid: (r: Rect, text: string, size: number) => void;
  lab: (at: { x: number; y: number }, text: string, size: number) => void;
  /** A filled box, with an outline when it holds something to read. */
  tile: (r: Rect) => void;
  panel: (r: Rect) => void;
  circle: (at: { x: number; y: number }, r: number) => void;
  line: (x0: number, y0: number, to: readonly [number, number]) => void;
}

export function penOf(g: Graphics, { T, area, color, put }: blockkit.GlyphPen): Pen {
  const kit = blockart.glyphKit(g, { T, color, put });
  const tile = (r: Rect): void => {
    kit.rect(r.x, r.y, r.w, r.h, kit.soft);
  };
  return {
    a: area,
    mid: (r, text, size) => {
      put(text, r.x + r.w / 2, r.y + r.h / 2, size);
    },
    lab: (at, text, size) => {
      put(text, at.x + (text.length * size * 0.6) / 2, at.y, size);
    },
    tile,
    panel: (r) => {
      tile(r);
      g.roundRect(r.x, r.y, r.w, r.h, 1.5).stroke({ width: 1.2, color: kit.line, alpha: 0.85 });
    },
    circle: (at, r) => {
      // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill
      g.circle(at.x, at.y, r).fill({ color: kit.soft }).stroke({ width: 1.4, color: kit.line });
    },
    line: (x0, y0, [x1, y1]) => {
      kit.stub(x0, y0, x1, y1);
    },
  };
}

/** `n` boxes side by side over `r`, `gap` apart. */
export const across = (r: Rect, n: number, gap = 3): Rect[] =>
  Array.from({ length: n }, (_, k) => {
    const w = (r.w - (n - 1) * gap) / n;
    return { x: r.x + k * (w + gap), y: r.y, w, h: r.h };
  });

/** `n` boxes one under the other over `r`, `gap` apart. */
export const down = (r: Rect, n: number, gap = 3): Rect[] =>
  Array.from({ length: n }, (_, k) => {
    const h = (r.h - (n - 1) * gap) / n;
    return { x: r.x, y: r.y + k * (h + gap), w: r.w, h };
  });

/** The symbol's area: the block under its name. */
export function symbolArea({ x, y, w, h }: Rect, sub: boolean): Rect {
  const head = sub ? 50 : 34;
  return { x: x + 12, y: y + head, w: w - 24, h: h - head - 12 };
}
