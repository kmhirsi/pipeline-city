/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
// The helper slot on the board drawing (HELPER.md): the flat connector with its two rows of legs, the outline of the module that covers it, printed on
// the board with the slot's name, and the pads of the two posts that hold the module's west side.

import { box, disc, label } from '@/core/render/ink';
import type { Scene } from './boardScene';
import { helperConn, helperContacts, helperPosts } from './layout/pins';

export function drawHelper({ g, P, labels, geo }: Scene): void {
  const r = geo.helper;
  if (!r) {
    return;
  }
  box(g, r.x, r.y, r.w, r.h, 14, { stroke: P.silk, lw: 4, sa: 0.45 });
  const c = helperConn(r);
  for (const side of ['w', 'e'] as const) {
    for (const [x, y] of helperContacts(r, side)) {
      g.rect(x - 12, y - 5, 24, 10);
    }
  }
  g.fill({ color: P.via, alpha: 0.75 });
  box(g, c.x, c.y, c.w, c.h, 6, { fill: P.dark, stroke: P.edge, lw: 4 });
  box(g, c.x + 27, c.y + 16, 20, c.h - 32, 4, { fill: '#000000', fa: 0.5 });
  for (const [x, y] of helperPosts(r)) {
    disc(g, x, y, 30, { fill: P.panel, stroke: P.edge, lw: 5 });
  }
  const at = { x: r.x + (c.x - r.x) / 2, y: r.y + r.h / 2 };
  labels.addChild(label('HELPER', at.x, at.y - 34, 52, P.silk, { anchor: [0.5, 0.5], a: 0.7 }));
  labels.addChild(label('CACHE or MATHS', at.x, at.y + 22, 28, P.silk, { anchor: [0.5, 0.5], a: 0.55 }));
}
