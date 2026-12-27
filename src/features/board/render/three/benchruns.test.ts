// The second PC's cords through the room (benchruns.ts): held all along, their holders on something, and through no other cord.
import { afterAll, describe, expect, it } from 'vitest';
import type { V3 } from '@/core/render/three/rope';
import { DESK_Y, setLayoutTier } from '../layout/layout';
import { benchHolds, boxRun, secondLan } from './benchruns';
import { deskHole, GROMMET, videoHole } from './machine/overdesk';
import * as runs from './roomruns';
import { adrift, between, empty, FREE, longest } from './roomruns.testkit';

const TIERS = [0, 1, 2, 3];
const LAN = 63,
  VIDEO = 58;

afterAll(() => {
  setLayoutTier(0, 0);
});

/** The first PC's cords that never move. */
function others(): V3[][] {
  const h = deskHole(),
    to = videoHole();
  return [
    runs.ispRun(LAN, { x: h.x, z: h.z + GROMMET.lead }).pts,
    runs.lanRun(LAN).pts,
    runs.videoRun([h.x, -DESK_Y, h.z + GROMMET.video], [to.x, -DESK_Y, to.z]),
  ];
}

describe.each(TIERS)('the second PC’s lines with the desk of case %i', (t) => {
  it('are held all along, by what stands on the wall or under the desk', () => {
    setLayoutTier(t, t);
    const lan = secondLan(LAN, videoHole()),
      trunk = benchHolds();
    expect(longest(lan.pts, [...lan.holds, ...trunk], LAN)).toBeLessThan(FREE);
    expect(longest(boxRun(VIDEO), trunk, VIDEO)).toBeLessThan(FREE);
    expect(adrift([...lan.holds, ...trunk])).toStrictEqual([]);
    expect(empty(lan)).toStrictEqual([]);
  });

  it('go through no other cord', () => {
    setLayoutTier(t, t);
    const lan = secondLan(LAN, videoHole()).pts,
      box = boxRun(VIDEO);
    const gaps = others().flatMap((o) => [between(lan, o), between(box, o)]);
    expect(Math.min(...gaps)).toBeGreaterThan(LAN + VIDEO);
    expect(between(lan, box)).toBeGreaterThan(LAN + VIDEO);
  });
});
