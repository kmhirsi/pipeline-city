// The curved sheets of the air conditioner: a line of its side drawn out along the unit, smooth over its bends (the case kit's slabs have flat facets).
import { BufferAttribute, BufferGeometry, Mesh, SplineCurve, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { place } from '@/core/render/three/geometry';
import { mm } from '@/features/board/render/three/rack/plan';
import { BODY, FORMS } from './plan';
import type * as planTypes from './plan';

const STEPS = 6;

/** The points of a smooth line through these, and which way each looks: to the left of the way, which is out of the body when it goes from the wall round the front. */
function smooth(side: readonly planTypes.Side[]): { at: Vector2; out: Vector2 }[] {
  const curve = new SplineCurve(side.map(([z, y]) => new Vector2(z, y))),
    n = (side.length - 1) * STEPS;
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = curve.getTangent(k / n);
    return { at: curve.getPoint(k / n), out: new Vector2(t.y, -t.x) };
  });
}

/** The outline of a line of the side, as the case kit's walls take it (units). `apart`: no two points are nearer than this (mm), for a wall with a bevel. */
export function outline(side: readonly planTypes.Side[], apart = 0): Vector2[] {
  const kept: Vector2[] = [];
  for (const { at } of smooth(side)) {
    const last = kept.at(-1);
    if (!last || last.distanceTo(at) >= apart) {
      kept.push(at);
    }
  }
  return kept.map((at) => new Vector2(mm(at.x), mm(at.y)));
}

/** A sheet along the unit from `x0` to `x1` (mm), its section the smooth line `side`. */
export function sheet(
  side: readonly planTypes.Side[],
  [x0, x1]: readonly [number, number],
  m: threeTypes.Material,
): Mesh {
  const line = smooth(side),
    pos = new Float32Array(line.length * 6),
    normal = new Float32Array(line.length * 6),
    uv = new Float32Array(line.length * 4),
    index: number[] = [];
  for (const [k, { at, out }] of line.entries()) {
    pos.set([mm(x0), mm(at.y), mm(at.x), mm(x1), mm(at.y), mm(at.x)], k * 6);
    normal.set([0, out.y, out.x, 0, out.y, out.x], k * 6);
    uv.set([0, k / (line.length - 1), 1, k / (line.length - 1)], k * 4);
    if (k > 0) {
      const a = 2 * k - 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(pos, 3));
  g.setAttribute('normal', new BufferAttribute(normal, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setIndex(index);
  return place(new Mesh(g, m));
}

const BASE = FORMS.aircon1;
/** A line of the side at the size of another form. */
export const sized = (side: readonly planTypes.Side[], { h, d }: planTypes.Form): planTypes.Side[] =>
  side.map(([z, y]) => [(z * d) / BASE.d, (y * h) / BASE.h] as const);

/** Where the front is at this height, and how it leans (the turn round x that lays a face on it). */
export function frontAt(form: planTypes.Form, y: number): { z: number; lean: number } {
  const line = smooth(sized(BODY.front, form)),
    [near] = line.toSorted((a, b) => Math.abs(a.at.y - y) - Math.abs(b.at.y - y));
  return near ? { z: near.at.x, lean: -Math.atan2(near.out.y, near.out.x) } : { z: form.d, lean: 0 };
}
