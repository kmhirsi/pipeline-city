/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
// The flat picture of a helper module (thumbart.ts): the board, its chips with their legs, and the names on them, from the 3D model's own geometry.

import { Container, Graphics } from 'pixi.js';
import { box, label } from '@/core/render/ink';
import type { Theme } from '@/core/render/theme';
import { helperGeo, helperKind, lidRect } from './helpergeo';

export function helperArt(T: Theme, visual: string): Container {
  const root = new Container(),
    g = new Graphics(),
    geo = helperGeo(helperKind(visual), { x: 0, y: 0, w: 524, h: 552 }),
    lid = lidRect(geo),
    { r, chips, holes } = geo;
  root.addChild(g);
  box(g, r.x, r.y, r.w, r.h, 14, { fill: geo.kind === 'fpu' ? '#131518' : '#16294d', stroke: T.line, lw: 3 });
  for (const { feet } of chips) {
    for (const { at, side } of feet) {
      const tall = side === 'n' || side === 's';
      g.rect(at[0] - (tall ? 3.5 : 8), at[1] - (tall ? 8 : 3.5), tall ? 7 : 16, tall ? 16 : 7);
    }
  }
  g.fill({ color: '#b9babf' });
  for (const [k, { body: b }] of chips.entries()) {
    box(g, b.x, b.y, b.w, b.h, 5, { fill: '#1d1e22', stroke: '#4e5360', lw: 2 });
    if (!lid) {
      const name = k === 0 ? 'TAGS' : 'DATA';
      root.addChild(label(name, b.x + b.w / 2, b.y + b.h / 2, 30, '#959aa3', { anchor: [0.5, 0.5] }));
    }
  }
  if (lid) {
    box(g, lid.x, lid.y, lid.w, lid.h, 6, { fill: '#d4af5f', stroke: '#9a7a52', lw: 3 });
    root.addChild(label('MATHS', lid.x + lid.w / 2, lid.y + lid.h / 2, 48, '#45443a', { anchor: [0.5, 0.5] }));
  }
  for (const [x, y] of holes) {
    g.circle(x, y, 13).fill({ color: '#d6d1c2' });
  }
  return root;
}
