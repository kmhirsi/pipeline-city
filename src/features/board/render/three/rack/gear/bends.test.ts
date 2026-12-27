// No lead of a rack bends tighter than its kind of cable takes (docs/render/rack.md "The gear"): at rest, with a server on its way out, with the plugs of the switch and
// of the battery supply pulled. No WebGL.
import { describe, expect, it } from 'vitest';
import { bent, leastInside, sag } from './bends';
import { FULL_PLAN, HALF_PLAN, serversOf } from './layout';
import type * as leadTypes from './lead';
import { leadsOf } from './leads';
import { BOUGHT, sharpest } from './testbends';

type P = readonly [number, number, number];
const less = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const long = (a: P): number => Math.hypot(...a);

/** The way in which a lead leaves a plug. */
function wayOut({ kind, out, up }: leadTypes.PlugAt): P {
  const ways: Partial<Record<leadTypes.PlugKind, P>> = {
    rj45up: up,
    c13: [up[1] * out[2] - up[2] * out[1], up[2] * out[0] - up[0] * out[2], up[0] * out[1] - up[1] * out[0]],
  };
  return ways[kind] ?? out;
}

/** For each end of a lead in a plug (a strip's own and one that is clamped at the back of the panel have none): how straight it leaves its plug (the cosine of the angle). */
function startsOf(l: leadTypes.Lead, pose: leadTypes.LeadPose): { at: string; cos: number }[] {
  const { way, plugs } = l.shape(pose);
  return [way, way.toReversed()].flatMap(([a = [0, 0, 0], b = a], k) => {
    const plug = plugs[k === 0 ? 0 : 1],
      [x, y, z] = less([b[0], b[1], b[2]], [a[0], a[1], a[2]]),
      [ox, oy, oz] = wayOut(plug);
    return plug.kind === 'none'
      ? []
      : [{ at: `${l.name} at its ${plug.kind}`, cos: (x * ox + y * oy + z * oz) / long([x, y, z]) }];
  });
}

describe.each([
  ['half', HALF_PLAN],
  ['full', FULL_PLAN],
  ['bought', BOUGHT],
] as const)('the bends of the %s rack', (_, plan) => {
  const leads = leadsOf(plan),
    n = serversOf(plan).length,
    /** The leads that bend too tight, each with the radius at the inside of its bend and the least it may be; `held`: a hand may bend a lead twice as tight. */
    tight = (pose: leadTypes.LeadPose, held = 1): string[] =>
      leads.flatMap((l) => {
        const inside = sharpest(l.shape(pose).way, l.bend) - l.r,
          least = leastInside(l) / held;
        return inside < least - 0.05 ? [`${l.name}: ${inside.toFixed(1)} under ${least.toFixed(1)}`] : [];
      });

  it('are wide enough at rest', () => {
    expect(tight({ servers: Array.from({ length: n }, () => 0), switch: 0, battery: 0 })).toStrictEqual([]);
  });

  it.each([0.1, 0.25, 0.5, 0.75, 1])('are wide enough with every server %d of the way out', (u) => {
    expect(tight({ servers: Array.from({ length: n }, () => u), switch: 0, battery: 0 })).toStrictEqual([]);
  });

  it.each([0.25, 0.5, 0.65, 0.8, 1])('are not folded while a hand holds the plugs %d of the way out', (u) => {
    expect(tight({ servers: Array.from({ length: n }, () => 0), switch: u, battery: u }, 2)).toStrictEqual([]);
  });

  it('start straight at a plug, as its boot holds the lead', () => {
    const at = { servers: Array.from({ length: n }, () => 0), switch: 0, battery: 0 },
      ends = leads.flatMap((l) => startsOf(l, at));
    expect(ends.filter((e) => e.cos < 0.985)).toStrictEqual([]);
  });
});

describe('a way with arcs', () => {
  it('bends by the radius that it is given, and keeps its ends', () => {
    const way = [
        [0, 0, 0],
        [100, 0, 0],
        [100, 80, 0],
      ] as const,
      p = bent(way, 20);
    expect(p[0]).toStrictEqual([0, 0, 0]);
    expect(p.at(-1)).toStrictEqual([100, 80, 0]);
    expect(sharpest(way, 20)).toBeCloseTo(20);
  });

  it('says when two bends do not fit between them', () => {
    const way = [
      [0, 0, 0],
      [100, 0, 0],
      [100, 20, 0],
      [0, 20, 0],
    ] as const;
    expect(sharpest(way, 20)).toBeCloseTo(10);
  });

  it('hangs between two clips in one wide curve', () => {
    const [a, b] = [[0, 100, 0] as const, [0, 100, 200] as const],
      low = sag(a, b, 8);
    expect(low.slice(0, 3)).toStrictEqual([0, 92, 100]);
    expect(sharpest([a, low, b], 5)).toBeGreaterThan(300);
  });
});
