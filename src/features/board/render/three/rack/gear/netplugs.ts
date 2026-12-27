// The network plugs of a rack (docs/render/rack.md "The gear"): the PC's own (`rj45plug3d.ts`) on a slim lead, and the one of a server's rear, whose lead leaves it upward,
// so that it needs no room behind the server. The jack's middle at the origin, +z out of it, the latch under it.
import { Group } from 'three';
import { rj45Plug } from '../../rj45plug3d';
import { rj45Jack } from '../../plugspec3d';
import { RJ45_UP } from './lead';
import { block, mm, pvcMat, relief } from './parts';
import { DATA_R } from './rearlanes';

/** The straight plug, `l` off its mouth to where its lead leaves it. */
export function straightPlug(tone: number): ReturnType<typeof rj45Plug> {
  const fit = rj45Jack(mm(1), mm(DATA_R), tone);
  return rj45Plug(fit);
}

export function upPlug(tone: number): Group {
  const g = new Group(),
    m = pvcMat(tone),
    clear = pvcMat(0xc9_cf_d6),
    neck = relief({ z0: 0, z1: mm(RJ45_UP.up - 6), r0: mm(4), r1: mm(DATA_R + 0.35), pitch: mm(2), rib: mm(0.35) }, m),
    up = new Group();
  up.add(neck);
  up.rotation.x = -Math.PI / 2;
  up.position.set(0, mm(6), mm(RJ45_UP.out));
  g.add(
    block({ x: [-5.6, 5.6], y: [-3.2, 3.2], z: [-6, 1.4] }, clear, 0.5),
    block({ x: [-6.2, 6.2], y: [-4.6, 6.4], z: [1, 13.4] }, m, 1.8),
    // (the latch's thumb end, under the body)
    block({ x: [-3, 3], y: [-6.4, -5.4], z: [-2, 9] }, clear, 0.4),
    up,
  );
  return g;
}
