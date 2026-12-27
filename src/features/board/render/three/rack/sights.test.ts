// What each view of a server shows, and where the hand finds its places. No WebGL.
import { describe, expect, it } from 'vitest';
import { Group, Vector3 } from 'three';
import { must } from '@/core/render/must';
import { ServerGrips } from './grips';
import type { Leads } from './handparts';
import { CHASSIS, mm } from './plan';
import { shutPose } from './poses';
import type * as posesTypes from './poses';
import { sightBox } from './sights';

const plan = CHASSIS.short;
const server = (way: number) => {
  const root = new Group();
  root.position.z = mm(way);
  root.updateMatrixWorld(true);
  return { root, plan, way };
};
/** How far to the front the view of a server at home goes. */
const at = (sight: 'front' | 'rear', open: boolean): number => sightBox(server(0), sight, open).max.z;

describe('the views of a server', () => {
  it('shows one place, however far out the server is when the view starts', () => {
    for (const sight of ['front', 'open', 'cpu', 'cards', 'rear'] as const) {
      const [a, b] = [0, 200].map((way) => sightBox(server(way), sight));
      expect(must(a, 'at home').min.distanceTo(must(b, 'on its way').min)).toBeCloseTo(0, 3);
    }
  });

  it('follows the front of a server that is out; its rear is the one at home', () => {
    expect(at('front', true) - at('front', false)).toBeCloseTo(mm(plan.pull), 3);
    expect(at('rear', true)).toBe(at('rear', false));
  });
});

const OPEN = { slide: 1, lid: 1, guide: 1, riser: 1 } as const;
const PLACES = [
  'drive-bay0',
  'psu-bay0',
  'fan-bay0',
  'socket-s0',
  'heatsink-s0',
  'dimm0',
  'pcie0',
  'cable.cord:psu-bay0',
  'cable.lan',
];
const pose = (over: Partial<posesTypes.ServerPose> = {}): posesTypes.ServerPose => ({ ...shutPose(), ...over });

describe('the places of a server that answer the hand', () => {
  const g = new ServerGrips(plan),
    reached = (p: posesTypes.ServerPose | null, cords?: Leads): string[] => {
      g.show(p, cords);
      return PLACES.filter((slot) => g.reaches(slot));
    },
    plugZ = (cords: Leads): number => {
      g.show(pose(), cords);
      return must(g.boxOf('cable.lan'), 'the plug').getCenter(new Vector3()).z;
    };

  it('has its drives and supplies when it is shut, and the rest as it opens', () => {
    expect(reached(null)).toStrictEqual([]);
    expect(reached(pose())).toStrictEqual(['drive-bay0', 'psu-bay0', 'cable.cord:psu-bay0', 'cable.lan']);
    expect(reached(pose({ slide: 1, lid: 1 }))).toContain('fan-bay0');
    expect(reached(pose({ slide: 1, lid: 1 }))).not.toContain('dimm0');
    expect(reached(pose(OPEN))).toStrictEqual(PLACES);
  });

  it('has the plug of a cord in its inlet or beside it, not on its way, and none on a supply that is out', () => {
    const cord = 'cable.cord:psu-bay0';
    expect(reached(pose(), [1, 0, 1])).toContain(cord);
    expect(reached(pose(), [0.5, 0, 0])).not.toContain(cord);
    expect(reached(pose({ psu: [1, 0] }), [1, 0, 0])).not.toContain(cord);
  });

  it('moves the box of a loose plug to where the plug hangs', () => {
    expect(plugZ([0, 0, 1])).toBeLessThan(plugZ([0, 0, 0]));
  });

  it('knows where a place will be while the server is on its way out', () => {
    g.show(pose());
    const early = must(g.boxOf('dimm0'), 'a stick');
    g.show(pose(OPEN));
    g.root.position.z = mm(plan.pull);
    const there = must(g.boxOf('dimm0'), 'a stick');
    g.root.position.z = 0;
    expect(early.min.distanceTo(there.min)).toBeCloseTo(0, 3);
    expect(g.boxOf('tpm0')).toBeNull();
  });
});
