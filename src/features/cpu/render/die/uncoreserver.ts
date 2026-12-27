// The painters of the outer blocks that only a server processor has (DIE.md "A server processor"): its ring and the link to the other socket. `uncore.ts` calls them
// with what the simulator said: the accesses to the shared cache, and the lines and orders that crossed the link.

/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
import type { Graphics } from 'pixi.js';
import { box } from '@/core/render/ink';
import type { Theme } from '@/core/render/theme';
import * as dieart from './dieart';

/** Where a painter paints: the block, with the colours and the instant (game ms). */
export interface Paint {
  g: Graphics;
  b: dieart.PlanBlock;
  T: Theme;
  now: number;
}

/** Something that crossed the link: how much of it is left to show (1 to 0), whether it was an order to drop a line, and a number that picks its lane. */
export interface Crossed {
  left: number;
  drop: boolean;
  seed: number;
}

/** Marching ticks on both rails of a side of the ring: up the west side and down the east side, so the two make one loop. `busy` is 0..1. */
export function ring({ g, b, T, now }: Paint, busy: number): void {
  if (busy <= 0.03) {
    return;
  }
  const r = b.rect,
    step = 26,
    len = 10,
    shift = (now * 0.08) % step,
    from = b.id === 'ring0' ? step - shift : shift;
  for (const x of [r.x + 5, r.x + r.w - 8]) {
    box(g, x, r.y + 4, 3, r.h - 8, 1.5, { fill: T.mul, fa: 0.25 * busy });
    for (let y = r.y + 4 + from; y < r.y + r.h - 4 - len; y += step) {
      g.rect(x, y, 3, len).fill({ color: T.ink, alpha: 0.8 * busy });
    }
  }
}

/** The link's lanes: the head of a line runs in from the west edge, the head of an order to drop one runs out to it. */
export function link({ g, b, T }: Paint, crossed: readonly Crossed[]): void {
  const cells = dieart.cellRects(b),
    { cols, rows } = b.grid ?? { cols: 1, rows: 1 };
  for (const { left, drop, seed } of crossed) {
    const lane = seed % rows,
      row = cells.slice(lane * cols, (lane + 1) * cols),
      [first] = row,
      last = row.at(-1);
    if (!first || !last) {
      continue;
    }
    const w = last.x + last.w - first.x,
      head = w * 0.3,
      run = drop ? left : 1 - left,
      color = drop ? T.bad : T.alu;
    box(g, first.x, first.y, w, first.h, 2, { fill: color, fa: 0.2 * left });
    box(g, first.x + (w - head) * run, first.y, head, first.h, 2, { fill: color, fa: 0.95 * left });
  }
  const f = Math.max(0, ...crossed.map((c) => c.left));
  if (f > 0) {
    box(g, b.rect.x + 1, b.rect.y + 1, b.rect.w - 2, b.rect.h - 2, 4, { stroke: T.st, lw: 2, sa: 0.5 * f });
  }
}
