// What joins the indoor unit to the rest: the trunk to the corner of the room with the two pipes, the drain and the cable in it, and its own socket with the
// game's plug and cord.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { rounded, tube } from '@/core/render/three/geometry';
import { pvcMat } from '@/core/render/three/cordmats';
import { platesPlan } from '@/features/board/render/three/studiowall/plan';
import { addMains } from '@/features/board/render/three/studiowall/still';
import { swissPlug, swissReal } from '@/features/board/render/three/swissplug3d';
import { LEAD_R } from '@/features/board/render/three/rack/gear/mains';
import { block, drum, mat, mm } from '@/features/board/render/three/rack/gear/parts';
import { bent } from './inside';
import { LINES, PAPER, TRUNK } from './plan';

const { x0, y0, y1, d, out } = TRUNK;

/** The trunk's lid, which fades with the unit's cover: two lengths and their joint, and the sleeve at each end. */
export function lid(end: number): Group {
  const g = new Group(),
    white = mat(PAPER, { roughness: 0.42 }),
    joint = (x0 + end) / 2;
  g.name = 'aircon trunk';
  g.add(
    block({ x: [x0 + 6, end + 2], y: [y0, y1], z: [3, d] }, white, 5),
    block({ x: [joint - 17, joint + 17], y: [y0 - 2.5, y1 + 2.5], z: [0, d + 2.5] }, white, 4),
    block({ x: [x0, x0 + 14], y: [y0 - 9, y1 + 9], z: [0, d + 8] }, white, 4),
    block({ x: [end - 16, end + 1], y: [y0 - 3, y1 + 3], z: [0, d + 3] }, white, 4),
  );
  return g;
}

/** The wide pipe with the cold gas and the thin one, both in their foam, from `into` to the hole in the wall. */
function foamed(into: number, pale: threeTypes.Material): Group {
  const g = new Group(),
    foam = mat(0x2a_2d_32, { roughness: 0.95 }),
    { gas, liquid } = LINES;
  for (const [k, p] of [gas, liquid].entries()) {
    const at = out + (k === 0 ? 14 : -14);
    g.add(
      bent(
        [
          [into, p.y, p.z],
          [at, p.y, p.z],
          [at, p.y, -30],
        ],
        { r: p.r, round: 24 },
        foam,
      ),
    );
    // (the bands that hold the foam)
    for (const x of [-520, -640, -750]) {
      g.add(
        block(
          { x: [x - 5, x + 5], y: [p.y - p.r - 0.8, p.y + p.r + 0.8], z: [p.z - p.r - 0.8, p.z + p.r + 0.8] },
          pale,
          4,
        ),
      );
    }
  }
  return g;
}

/** The trunk's back and what lies in it: the two pipes, the drain and the cable. */
export function lines(end: number): Group {
  const g = new Group(),
    pale = mat(0xb9_ba_bf, { roughness: 0.5 }),
    { drain } = LINES,
    into = end + 18;
  g.name = 'aircon lines';
  g.add(
    foamed(into, pale),
    bent(
      [
        [into, drain.y, drain.z],
        [out, drain.y, drain.z],
        [out, drain.y, -30],
      ],
      { r: drain.r, round: 20 },
      pale,
    ),
    bent(
      [
        [into, 114, 12],
        [out, 114, 12],
        [out, 114, -30],
      ],
      { r: 3.4, round: 12 },
      pvcMat(0xd4_af_5f),
    ),
    block({ x: [x0 + 4, end], y: [y0 + 2, y1 - 2], z: [0, 2] }, pale),
    drum({ x: mm(out), y: -mm(82), z0: mm(2), z1: mm(3), r: mm(44), sides: 32 }, mat(0x05_06_08, { roughness: 0.95 })),
  );
  return g;
}

/** Its socket beside it on the wall, with the plug and the cord, in units of 23 a mm: `from` is where the cord leaves the unit (mm there). */
export function outlet([x, y]: readonly [number, number], from: readonly [number, number, number]): Group {
  const g = new Group(),
    plan = platesPlan({ isp: [0, 0], mains: [mm(x), mm(y)], z: 0 }),
    [, socket] = plan.mains.sockets,
    tone = 0xb9_ba_bf,
    { body, l } = swissPlug(swissReal(mm(LEAD_R), tone)),
    head = new Group(),
    [sx, sy, sz] = socket.at;
  g.name = 'aircon outlet and cord';
  addMains(g, plan);
  body.position.z = l;
  head.add(body);
  head.position.set(sx, sy, sz);
  head.rotation.z = socket.roll;
  const line = rounded(
    [
      [sx, sy, sz + l - mm(2)],
      [sx, sy, sz + l + mm(24)],
      [sx, mm(y - 128), mm(20)],
      [mm(from[0] + 26), mm(from[1] - 62), mm(16)],
      [mm(from[0]), mm(from[1] - 26), mm(from[2])],
      [mm(from[0]), mm(from[1] + 12), mm(from[2])],
    ],
    mm(34),
    8,
  );
  g.add(head, tube(line, { r: mm(LEAD_R), sides: 10, segs: 90 }, pvcMat(tone)));
  return g;
}
