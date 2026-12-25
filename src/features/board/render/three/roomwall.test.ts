// The room's wall under the desk (roomwall.ts): the two plates low on the column, and the ISP's lead from its port through the grommet to the router, for
// every case, router and plan.
import { afterAll, describe, expect, it } from 'vitest';
import type { Solid, V3 } from '@/core/render/three/rope';
import { DESK_TOP, FLOOR_Y, PIER } from '@/features/room/render/three/roomplan';
import { DESK_Y, setLayoutTier } from '../layout/layout';
import { deskHole, GROMMET, overDesk } from './machine/overdesk';
import { roomLeadPts, roomPlates, shelfJack, underDesk } from './roomwall';
import { LEAD_LOOK } from './studiowall/lead';
import { quietCanvas } from './testutil';

quietCanvas();

const TIERS = [0, 1, 2, 3];
const SKIRTING = 1100;

/** How deep `p` is in the box (negative: that far out on its nearest side). */
const depthIn = (p: V3, s: Solid): number =>
  Math.min(...p.map((v, a) => Math.min(v - (s.min[a] ?? 0), (s.max[a] ?? 0) - v)));

/** The points and nine more on each stretch between two: a thin panel must not pass between two points. */
const along = (pts: readonly V3[]): V3[] =>
  pts.slice(1).flatMap((b, i) => {
    const a = pts[i] ?? b;
    return Array.from({ length: 10 }, (_, k): V3 => {
      const t = k / 10;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    });
  });

const dist = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Every router with every plan. */
const NETS = [1, 2, 3, 4].flatMap((router) => [1, 2, 3, 4, 5].map((isp) => ({ router, isp })));

afterAll(() => {
  setLayoutTier(0, 0);
});

describe('roomPlates', () => {
  it('stands the two plates side by side on the column, over the skirting, level, and low', () => {
    const { isp, mains } = roomPlates();
    expect(isp.x0).toBeGreaterThan(PIER.x0 + 200);
    expect(mains.x1).toBeLessThan(PIER.x1 - 200);
    expect(mains.x0 - isp.x1).toBeGreaterThan(300);
    expect((isp.y0 + isp.y1) / 2).toBeCloseTo((mains.y0 + mains.y1) / 2, 6);
    expect(Math.min(isp.y0, mains.y0)).toBeGreaterThan(SKIRTING - FLOOR_Y + 200);
    expect(Math.max(isp.y1, mains.y1)).toBeLessThan(5000 - FLOOR_Y);
  });

  it('gives the PC and the monitor a socket each, and leaves the third for the power strip', () => {
    const { mains } = roomPlates(),
      taken = new Set([mains.outlet.pcmains, mains.outlet.monmains]);
    expect(mains.sockets.map(({ at }) => taken.has(at))).toStrictEqual([false, true, true]);
  });
});

function assertLead(): void {
  for (const net of NETS) {
    const pts = roomLeadPts(net),
      [first = [0, 0, 0]] = pts,
      last = pts.at(-1) ?? first;
    // (each end leaves its plug, in front of its jack and level with it)
    const { jack } = roomPlates().isp,
      wan = shelfJack(net.router, 4).at;
    for (const [end, port] of [
      [first, jack],
      [last, wan],
    ] as const) {
      expect(Math.hypot(end[0] - port[0], end[1] - port[1])).toBeLessThan(5);
      expect(end[2]).toBeGreaterThan(port[2]);
      expect(dist(end, port)).toBeLessThan(2600);
    }
    // through the desk by the grommet's hole and nowhere else, and out of the case and the monitor
    const top = -DESK_Y,
      under = top - DESK_TOP,
      { x, z } = deskHole();
    for (const p of pts.filter(([, y]) => y < top - 1 && y > under + 1)) {
      expect(Math.hypot(p[0] - x, p[2] - z)).toBeLessThan(GROMMET.r - LEAD_LOOK.r);
    }
    const solids = [...overDesk(DESK_Y).room.solids, ...underDesk().solids];
    for (const p of along(pts)) {
      expect(p[1]).toBeGreaterThan(-FLOOR_Y);
      expect(p[2]).toBeGreaterThan(0);
      expect(Math.max(...solids.map((s) => depthIn(p, s)))).toBeLessThan(5);
    }
  }
}

describe('roomLead', () => {
  it.each(TIERS)('case %i: runs from the port to the router through the grommet, clear of what stands there', (t) => {
    setLayoutTier(t, t);
    expect.hasAssertions();
    assertLead();
  });
});
