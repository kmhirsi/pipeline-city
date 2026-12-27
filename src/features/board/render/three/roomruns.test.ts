// What holds the cables (roomruns.ts): no cord hangs in the air with nothing to hold it. Every point of a cord is near something along it: an end (a plug, a
// hole), a holder on its wall, or what it lies on.
import { afterAll, describe, expect, it } from 'vitest';
import type { Solid, V3 } from '@/core/render/three/rope';
import { DESK_Y, setLayoutTier } from '../layout/layout';
import { deskHole, GROMMET, videoHole } from './machine/overdesk';
import * as runs from './roomruns';
import { adrift, empty, FREE, longest, walk } from './roomruns.testkit';
import { roomLead } from './roomwall';
import { LEAD_LOOK, leadStrands } from './studiowall/lead';
import { SKIRT } from './studiowall/plan';
import { quietCanvas } from './testutil';

quietCanvas();

const TIERS = [0, 1, 2, 3];

afterAll(() => {
  setLayoutTier(0, 0);
});

/** The longest free stretch of each cord of the room. */
function stretches(): [string, number][] {
  const h = deskHole(),
    to = videoHole(),
    still = runs.roomHolds(to),
    hole: V3 = [h.x + GROMMET.mains.dx, 10 - DESK_Y, h.z + GROMMET.mains.dz],
    video = runs.videoRun([h.x, -DESK_Y, h.z + GROMMET.video], [to.x, -DESK_Y, to.z]),
    lan = runs.lanRun(63);
  const isp = [1, 2, 3, 4].map((router): [string, number] => {
    const net = { router, isp: 3 },
      run = roomLead(net),
      cord = leadStrands(run, net).flat();
    return [`isp, router ${router}`, longest(cord, run.held?.holds ?? [], LEAD_LOOK.r)];
  });
  return [
    ['pcmains', longest(runs.mainsRun('pcmains', hole), still, 76)],
    ['monmains', longest(runs.mainsRun('monmains', hole), still, 76)],
    ['video', longest(video, still, 69)],
    ['lan', longest(lan.pts, lan.holds, 63)],
    ...isp,
  ];
}

/** The distances between the holders' middles, up the wall. */
function gapsUp(holds: readonly Solid[]): number[] {
  const ys = holds.map((s) => (s.min[1] + s.max[1]) / 2).toSorted((a, b) => a - b);
  return ys.slice(1).map((y, i) => y - (ys[i] ?? y));
}

describe('the held runs', () => {
  it.each(TIERS)('case %i: every cord of the room is held, all along', (t) => {
    setLayoutTier(t, t);
    expect(stretches().filter(([, far]) => far > FREE)).toStrictEqual([]);
  });

  it('stands each holder on the wall or under the desk, round its cord', () => {
    setLayoutTier(0, 0);
    const h = deskHole(),
      isp = runs.ispRun(63, { x: h.x, z: h.z + GROMMET.lead }),
      lan = runs.lanRun(63);
    const holds = [...isp.holds, ...lan.holds, ...runs.roomHolds(videoHole())];
    expect(adrift(holds)).toStrictEqual([]);
    expect([...empty(isp), ...empty(lan)]).toStrictEqual([]);
  });

  it("holds a cord on the studio's wall from its skirting to under its plate, no part of it behind either", () => {
    const at = { x: 0, floor: -7000, face: 700, to: 1000, r: 76 },
      { pts, holds } = runs.studioRise(at);
    const cord = walk(pts).map(({ p }) => p),
      low = cord.filter((p) => p[1] - at.r < at.floor + SKIRT.h),
      lowest = Math.min(...cord.map((p) => p[1]));
    expect(Math.max(...gapsUp(holds))).toBeLessThanOrEqual(runs.PITCH);
    expect(Math.min(...cord.map((p) => p[2]))).toBeGreaterThan(at.face + at.r);
    expect(Math.min(...low.map((p) => p[2]))).toBeGreaterThan(at.face + SKIRT.d + at.r);
    expect(lowest).toBeGreaterThan(at.floor + at.r);
  });
});
