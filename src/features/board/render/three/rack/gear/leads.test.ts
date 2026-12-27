// The leads of a rack as data (docs/render/rack.md "The gear"): their plugs stand in real mouths, none goes through another, the arm keeps its length. No WebGL.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { rounded } from '@/core/render/three/geometry';
import { PANEL_JACK_Y, jackX } from '../patchpanel';
import { serverPorts } from '../ports';
import { FULL_PLAN, HALF_PLAN, chassisOf, oneOf, seatOf, serversOf } from './layout';
import type * as leadTypes from './lead';
import { leadsOf } from './leads';
import { portAt } from './switchface';

type P = [number, number, number];
/** The racks, and how far behind the posts a lead may lie: the half rack stands 22 mm before the wall. */
const PLANS = [
  ['half', HALF_PLAN, 22],
  ['full', FULL_PLAN, 90],
] as const;

const far = (a: readonly number[], b: readonly number[]): number =>
  Math.hypot(...a.map((v, i) => v - (b[i] ?? Number.NaN)));

/** Points of a lead each 2 mm or closer. */
function walk(l: leadTypes.Lead, pose: leadTypes.LeadPose): P[] {
  const way = rounded(
    l.shape(pose).way.map(([x, y, z]): P => [x, y, z]),
    l.bend,
  );
  return way.slice(1).flatMap((b, i) => {
    const a = must(way[i], 'a point'),
      n = Math.max(1, Math.ceil(far(a, b) / 2));
    return Array.from({ length: n }, (_, k): P => {
      const at = (c: 0 | 1 | 2): number => a[c] + ((b[c] - a[c]) * k) / n;
      return [at(0), at(1), at(2)];
    });
  });
}

const CELL = 8,
  SIDES = [-1, 0, 1];
const cellOf = (p: P): P => [Math.floor(p[0] / CELL), Math.floor(p[1] / CELL), Math.floor(p[2] / CELL)];
/** The pairs of leads that are in one another by more than `slack` mm. */
function clashes(leads: readonly leadTypes.Lead[], pose: leadTypes.LeadPose, slack: number): string[] {
  const grid = new Map<string, { l: leadTypes.Lead; p: P }[]>(),
    bad = new Set<string>();
  for (const l of leads) {
    const mine = walk(l, pose);
    for (const p of mine) {
      const [x, y, z] = cellOf(p),
        near = SIDES.flatMap((i) =>
          SIDES.flatMap((j) => SIDES.flatMap((k) => grid.get(`${x + i} ${y + j} ${z + k}`) ?? [])),
        );
      for (const o of near) {
        if (far(p, o.p) < l.r + o.l.r - slack) {
          bad.add(`${o.l.name} | ${l.name}`);
        }
      }
    }
    for (const p of mine) {
      const key = cellOf(p).join(' ');
      grid.set(key, [...(grid.get(key) ?? []), { l, p }]);
    }
  }
  return [...bad];
}

describe.each(PLANS)('the leads of the %s rack', (_, plan, behind) => {
  const leads = leadsOf(plan),
    { rail } = plan.rack,
    servers = serversOf(plan),
    poseAt = (u: number): leadTypes.LeadPose => ({
      servers: servers.map((__, j) => (j === 1 ? u : 0)),
      switch: u,
      battery: u,
    }),
    ends = (kind: leadTypes.PlugKind, u = 0) =>
      leads.flatMap((l) =>
        l
          .shape(poseAt(u))
          .plugs.filter((p) => p.kind === kind)
          .map((p) => p.at),
      ),
    meets = (kind: leadTypes.PlugKind, at: readonly number[], u = 0): boolean =>
      ends(kind, u).some((p) => far(p, at) < 0.7);

  it('has a plug in every mouth of every server, at home and out', () => {
    for (const u of [0, 1]) {
      for (const [j, g] of servers.entries()) {
        const c = chassisOf(plan, g),
          out = Number(poseAt(u).servers[j]) * c.pull,
          { inlets, lan, management } = serverPorts(c),
          inRack = ([x, y, z]: readonly [number, number, number]) => [x, seatOf(g) + y, rail + z + out];
        for (const at of inlets) {
          expect(meets('c13', inRack(at), u)).toBe(true);
        }
        for (const at of [...lan, management]) {
          expect(meets('rj45', inRack(at), u)).toBe(true);
        }
      }
    }
  });

  it('joins a jack of the panel to a port of the switch for each', () => {
    const sw = must(oneOf(plan, 'switch'), 'the switch'),
      panel = must(oneOf(plan, 'panel'), 'the panel'),
      jacks = Array.from({ length: 24 }, (__, k) => jackX(k)),
      patch = leads.filter((l) => l.name.startsWith('patch')),
      ports = new Set<number>();
    expect(patch.length).toBeGreaterThanOrEqual(servers.length * 3);
    for (const l of patch) {
      const [from, to] = l.shape(poseAt(0)).plugs;
      expect(from.at[1]).toBeCloseTo(seatOf(panel) + PANEL_JACK_Y);
      expect(jacks.some((x) => Math.abs(x - from.at[0]) < 0.01)).toBe(true);
      ports.add(
        Array.from({ length: 28 }, (__, p) => portAt(p)).findIndex(
          (p) => Math.abs(p.x - to.at[0]) + Math.abs(seatOf(sw) + p.y - to.at[1]) < 0.01,
        ),
      );
    }
    expect(ports.has(-1)).toBe(false);
    expect(ports.size).toBe(patch.length);
  });

  it('has no lead in another; one that is pulled or on its arm may lie on its neighbour', () => {
    expect(clashes(leads, poseAt(0), 0.9)).toStrictEqual([]);
    for (const u of [0.25, 0.5, 1]) {
      expect([u, ...clashes(leads, poseAt(u), 3)]).toStrictEqual([u]);
    }
  });

  it('keeps every lead over the floor and off the wall behind the rack', () => {
    for (const l of leads.filter((o) => /^(?:power|data|patch)/u.test(o.name))) {
      for (const [, y, z] of walk(l, poseAt(0))) {
        expect(y).toBeGreaterThan(l.r);
        expect(z - l.r).toBeGreaterThan(-behind);
      }
    }
  });
});
