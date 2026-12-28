/* oxlint-disable import/max-dependencies -- the switch is checked against the shelf, the duct and the rules of the rack's leads */
// The small switch of a shelf: its leads go round its side to the duct and stay clear of the PC beside it, its lights say what its ports do, and it costs little. No WebGL.
import { describe, expect, it } from 'vitest';
import type { Object3D } from 'three';
import { ON_BOARD, SHELF } from '@/features/room/render/three/spots';
import { isMesh } from '@/core/render/three/nodes';
import { DUCT } from '../../skirtruns';
import { quietCanvas } from '../../testutil';
import { mm } from '../plan';
import { bent, leastInside } from './bends';
import { DUCT_Z, SMALL, SMALL_PORTS, smallLeads } from './smallleads';
import type * as smallleadsTypes from './smallleads';
import { SmallSwitch } from './smallswitch';
import { sharpest } from './testbends';

quietCanvas();

const ALL = SMALL_PORTS.map((port) => ({ port, link: port === 0 })),
  LEADS = smallLeads(ALL),
  /** The post's inner face in the bay, where its foot is. */
  POST = -SHELF.w / 2 + SHELF.post;

/** Where a lead ends, in the shelf's own frame: across, and off the wall; and how far that is along the switch. */
const endOf = ({ way }: smallleadsTypes.SmallLead): { x: number; z: number; along: number } => {
  const [x, y, z] = way.at(-1) ?? [Number.NaN, Number.NaN, Number.NaN];
  return { x: POST + mm(y), z: SHELF.z1 + mm(z), along: Math.abs(x) };
};

describe('the leads of the small switch', () => {
  it.each(LEADS.map((l, k) => [k, l] as const))('lead %i ends in the duct of the shelf', (_, l) => {
    const { x, z, along } = endOf(l);
    expect(z).toBe(SHELF.z1 + mm(DUCT_Z));
    expect(z).toBeLessThan(DUCT.z1);
    expect(along).toBeLessThan(SMALL.w / 2);
    expect(x).toBeGreaterThan(DUCT.x0);
    expect(x).toBeLessThan(DUCT.x1);
  });

  it.each(LEADS.map((l, k) => [k, l] as const))('lead %i is clear of the PC', (_, { way, look }) => {
    const high = Math.max(...bent(way, look.bend).map(([, y]) => y)) + look.r;
    expect(ON_BOARD.ports - (POST + mm(high))).toBeGreaterThan(mm(8));
  });

  const cables = LEADS.filter((l) => l.plug !== null);
  it.each(cables.map((l, k) => [k, l] as const))('the lead of port %i bends as a cable may', (_, { way, look }) => {
    expect(sharpest(way, look.bend) - look.r).toBeGreaterThan(leastInside(look) - 0.05);
  });
});

/** How many meshes show under `root`. */
function draws(root: Object3D): number {
  let n = 0;
  root.traverseVisible((o) => {
    n += isMesh(o) ? 1 : 0;
  });
  return n;
}
/** The lights that shine, by their number: two rows in which each port has two, its link and its traffic, then comes the power. */
function lit(root: Object3D): number[] {
  const lamps = root.getObjectByName('lamps'),
    at = lamps && isMesh(lamps) ? lamps.geometry.getAttribute('color') : null;
  return Array.from({ length: (at?.count ?? 0) / 4 }, (_, k) => k).filter(
    (k) => Math.max(at?.getX(k * 4) ?? 0, at?.getY(k * 4) ?? 0) > 0.1,
  );
}

describe('the model of the small switch', () => {
  it('is a few draws, and fewer from afar', () => {
    const sw = new SmallSwitch(ALL);
    expect(draws(sw.root)).toBeLessThanOrEqual(16);
    sw.see(false);
    expect(draws(sw.root)).toBeLessThanOrEqual(6);
    sw.dispose();
  });

  it('lights the link of a port that is up, its traffic, both over and under the jack, and its own power', () => {
    const sw = new SmallSwitch(ALL),
      ports = SMALL_PORTS.map((p) => ({ up: p < 2, busy: Number(p === 1) }));
    sw.run(0, { on: true, ports });
    expect(lit(sw.root)).toStrictEqual([0, 2, 3, 16, 18, 19, 32]);
    sw.run(0, { on: false, ports });
    expect(lit(sw.root)).toStrictEqual([]);
    sw.dispose();
  });
});
