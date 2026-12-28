// Which triangles each picture is taken of.
import type * as packTypes from './pack';
import type * as soupTypes from './soup';
import { at, axisOf, isPlain, sides } from './types';
import type * as types from './types';

type Body = soupTypes.Body;

/** What the pictures are taken of: each chart's own bodies, and every painted one in its reach. */
export class Shots {
  readonly picks: number[] = [];
  private readonly known = new Map<Body, types.Shot>();
  constructor(
    private readonly soup: soupTypes.Soup,
    private readonly parts: readonly types.ShapePart[],
    /** The painted bodies, and those of them that a picture from above leaves out (`barsOn`). */
    private readonly painted: { all: readonly Body[]; bars: ReadonlySet<Body> },
  ) {}

  private shot(b: Body): types.Shot {
    let s = this.known.get(b);
    if (!s) {
      const index = this.parts[b.part]?.index ?? null;
      s = { part: b.part, copy: b.copy, start: this.picks.length, count: 3 * b.tris.length };
      for (const t of b.tris) {
        const from = at(this.soup.from, t);
        for (let c = 0; c < 3; c++) {
          this.picks.push(index ? at(index, from + c) : from + c);
        }
      }
      this.known.set(b, s);
    }
    return s;
  }

  of(g: packTypes.Group, c: types.Chart): types.Shot[] {
    const [a, b] = sides(g.way),
      z = axisOf(g.way),
      lo = Math.min(c.near, c.far),
      hi = Math.max(c.near, c.far),
      near =
        g.rotor > 0 || isPlain(g.look)
          ? []
          : this.painted.all.filter(
              (x) =>
                !(g.way === 2 && this.painted.bars.has(x)) &&
                at(x.hi, a) > c.u0 &&
                at(x.lo, a) < c.u1 &&
                at(x.hi, b) > c.v0 &&
                at(x.lo, b) < c.v1 &&
                at(x.hi, z) > lo &&
                at(x.lo, z) < hi,
            );
    return [...new Set([...g.pieces.flatMap((p) => p.own), ...near].flatMap((x) => x.fins ?? [x]))].map((x) =>
      this.shot(x),
    );
  }
}
