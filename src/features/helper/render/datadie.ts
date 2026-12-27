/* oxlint-disable unicorn/no-array-fill-with-reference-type -- Graphics.fill takes a fill style, it is not Array.fill */
// A data chip of the cache module: static RAM, one cell of the drawing for each line of 16 bytes it holds. A line in use is lit; the row driver opens the row of
// an access, and its four words show in the sense strip below.

import { Container, Graphics } from 'pixi.js';
import { box, label, mix } from '@/core/render/ink';
import type { Theme } from '@/core/render/theme';
import { dieFloor } from './diepanel';
import { DATA_DIE, dataGeom } from './helperplans';

/** An access as a data chip sees it: the place in this chip, the words of the line it has, and how far through the move it is. */
export interface DataHit {
  at: number;
  words: number;
  k: number;
  /** The line comes from the memory sticks, or from the CPU (a write), or goes to the CPU. */
  fills: boolean;
}

export class DataDie {
  readonly root = new Container();
  readonly words: Container[];
  private readonly useG = new Graphics();
  private readonly hitG = new Graphics();
  private readonly geom: ReturnType<typeof dataGeom>;
  private shown = '';

  /** Chip `index` of the module, `lines` lines in it. */
  constructor(
    private readonly T: Theme,
    { index, lines }: { index: number; lines: number },
  ) {
    this.geom = dataGeom(lines);
    const g = new Graphics(),
      names = new Container(),
      c = T.ld;
    dieFloor(g, T, { r: { x: 0, y: 0, ...DATA_DIE }, rim: c });
    for (let k = 0; k < lines; k++) {
      const r = this.geom.cell(k);
      g.rect(r.x, r.y, r.w, r.h);
    }
    g.fill({ color: mix(T.die, c, 0.16) });
    const { driver, line } = this.geom;
    for (const r of [driver, ...line]) {
      g.roundRect(r.x, r.y, r.w, r.h, 3)
        .fill({ color: mix(T.die, c, 0.12) })
        .stroke({ width: 2, color: c });
    }
    names.addChild(
      label(`DATA CHIP ${index}  static RAM, lines ${index * lines} to ${(index + 1) * lines - 1}`, 28, 32, 22, T.ink, {
        weight: '700',
      }),
    );
    const row = label('ROW DRIVER', driver.x + driver.w / 2, driver.y + driver.h / 2, 18, T.ink, {
      anchor: [0.5, 0.5],
      a: 0.85,
    });
    row.rotation = -Math.PI / 2;
    names.addChild(row, label('LINE', driver.x + 4, 440, 18, T.ink, { a: 0.85 }));
    for (const [k, r] of line.entries()) {
      names.addChild(label(`word ${k}`, r.x + r.w / 2, r.y + r.h / 2, 18, T.ink, { anchor: [0.5, 0.5], a: 0.7 }));
    }
    this.root.addChild(g, this.useG, this.hitG, names);
    this.words = [names];
  }

  /** The lines in use: the words of the module's map that are this chip's. */
  use(map: readonly number[]): void {
    const key = map.join(',');
    if (key === this.shown) {
      return;
    }
    this.shown = key;
    this.useG.clear();
    for (const [i, w] of map.entries()) {
      for (let b = 0; b < 32; b++) {
        if ((w >>> b) % 2 === 1) {
          const r = this.geom.cell(i * 32 + b);
          this.useG.rect(r.x, r.y, r.w, r.h);
        }
      }
    }
    this.useG.fill({ color: this.T.ld, alpha: 0.62 });
  }

  hit(h: DataHit | null): void {
    const { T, hitG, geom } = this;
    hitG.clear();
    if (!h) {
      return;
    }
    const c = geom.cell(h.at),
      { driver } = geom,
      color = h.fills ? T.st : T.alu;
    box(hitG, driver.x + driver.w, c.y, c.x - driver.x - driver.w, c.h, 0, { fill: color, fa: 0.3 });
    box(hitG, driver.x, c.y - 2, driver.w, c.h + 4, 2, { fill: color, fa: 0.8 });
    box(hitG, c.x - 3, c.y - 3, c.w + 6, c.h + 6, 3, { fill: color, stroke: T.ink, lw: 2.5 });
    for (const [k, r] of geom.line.entries()) {
      const has = Math.floor(h.words / 2 ** k) % 2 === 1;
      if (has && h.k >= k / 5) {
        box(hitG, r.x, r.y, r.w, r.h, 3, { fill: color, fa: 0.5 });
      }
    }
  }
}
