// The cable arm behind a server (docs/render/rack.md "The cable arm"): two trays that fold flat behind it and stretch out as it comes out, where `gear/arm.ts` says,
// so that the leads lie in them. New: a PC has none.
import { Group } from 'three';
import { SEG, post } from '@/core/render/three/geometry';
import { ASIDE, swung } from './armaside';
import { ARM, armLinks } from './gear/arm';
import { block, settled } from './kit';
import type * as kitTypes from './kit';
import { ARM as SWING, moveAt } from './moves';
import { mm } from './plan';
import type * as planTypes from './plan';

/** The tray's foot and head over the server's floor; its back and its open side, off the link's line toward the leads. */
const Y = [ARM.y - ARM.tall / 2, ARM.y + ARM.tall / 2] as const,
  TRAY = { back: -2, sheet: 1.1, open: 11 } as const;

const pin = (x: number, z: number, L: kitTypes.Looks): ReturnType<typeof post> =>
  post({ x: mm(x), y: -mm(Y[0] - 1.4), z: mm(z), r: mm(3.4), h: mm(ARM.tall + 2.8), sides: SEG.rod }, L.bright);

/** A link from its first joint (the origin) along +x, the leads on its +z side: a sheet with holes' worth of light, two lips, straps that open. */
function link(length: number, L: kitTypes.Looks): Group {
  const g = new Group(),
    { back, sheet, open } = TRAY,
    x = [9, length - 9] as const;
  g.add(
    block({ x, y: [Y[0] + 1, Y[1] - 1], z: [back, back + sheet] }, L.satin),
    block({ x, y: [Y[0] + 1, Y[0] + 1 + sheet], z: [back, open - 3] }, L.satin),
    block({ x, y: [Y[1] - 1 - sheet, Y[1] - 1], z: [back, open - 6] }, L.satin),
  );
  for (const e of [0, length]) {
    const ear = [Math.max(-4.5, e - 13), Math.min(length + 4.5, e + 13)] as const;
    g.add(
      block({ x: ear, y: [Y[0] - 0.6, Y[0] + 1], z: [-5, 5] }, L.satin, 0.4),
      block({ x: ear, y: [Y[1] - 1, Y[1] + 0.6], z: [-5, 5] }, L.satin, 0.4),
    );
  }
  for (const f of [0.18, 0.5, 0.82]) {
    const c = [length * f - 7, length * f + 7] as const;
    g.add(
      block({ x: c, y: [Y[0] + 0.4, Y[1] - 0.4], z: [open - 1, open] }, L.plastic, 0.3),
      block({ x: c, y: [Y[1] - 1.4, Y[1] - 0.2], z: [back - 0.8, open] }, L.plastic, 0.3),
      block({ x: c, y: [Y[0] + 0.2, Y[0] + 1.4], z: [back - 0.8, open] }, L.plastic, 0.3),
      block({ x: [c[0] + 3, c[1] - 3], y: [Y[1] - 10, Y[1] - 4], z: [open, open + 1] }, L.touch, 0.3),
    );
  }
  return settled(g);
}

/** The elbow: two pins between two straps. */
function elbowPiece(L: kitTypes.Looks): Group {
  const g = new Group(),
    half = (ARM.inner - ARM.outer) / 2;
  g.add(pin(0, half, L), pin(0, -half, L));
  for (const y of [Y[0] - 1.8, Y[1] + 0.6]) {
    g.add(block({ x: [-6, 6], y: [y, y + 1.2], z: [-half - 6, half + 6] }, L.satin, 0.4));
  }
  return settled(g);
}

/** A bracket off the slide's end with the pivot of a link at z 0: low enough that the leads go round it. */
function bracket(L: kitTypes.Looks, reach: number): Group {
  const g = new Group();
  g.add(
    block({ x: [-219, -217.4], y: [ARM.y - 24, ARM.y + 18], z: [-6, reach] }, L.satin),
    block({ x: [-219, ARM.x + 5], y: [Y[0] - 3.2, Y[0] - 1.9], z: [-6, 6] }, L.satin, 0.4),
  );
  return settled(g);
}

/** The arm of a server, in the server's frame. */
interface Arm {
  root: Group;
  anchors: readonly Group[];
  /** The server is `way` mm out; the arm is `u` aside (0 to 1). */
  pose: (way: number, u: number) => void;
}

export function cableArm(L: kitTypes.Looks, chassis: planTypes.Chassis): Arm {
  const { d, pull } = chassis,
    root = new Group(),
    { length } = armLinks(0, chassis),
    links = [link(length, L), link(length, L)] as const,
    elbow = elbowPiece(L),
    held = bracket(L, -ARM.inner + 4),
    rack = bracket(L, -ARM.outer + 4),
    // what a hand takes the arm off the server by: it goes with the arm
    grip = new Group();
  root.name = 'server cable arm';
  held.position.z = mm(-d + ARM.inner);
  rack.add(pin(ARM.x, 0, L));
  grip.add(pin(0, 0, L), block({ x: [-6, 6], y: [Y[1] + 0.8, Y[1] + 5], z: [-6, 6] }, L.touch, 1));
  settled(grip);
  root.add(...links, elbow, held, rack, grip);
  let was = '';
  return {
    root,
    anchors: [...links, elbow, rack, grip],
    pose: (way, u) => {
      const key = `${way}|${u}`;
      if (key === was) {
        return;
      }
      was = key;
      const { latch, swing } = moveAt(SWING, u),
        { inner, outer } = armLinks(way / pull, chassis),
        put = (g: Group, at: readonly [number, number], y = 0): [number, number] => {
          const [x, z] = swung(at, swing);
          g.position.set(mm(x), mm(y), mm(z - d - way));
          return [x, z];
        };
      for (const [i, l] of [inner, outer].entries()) {
        const g = links[i === 0 ? 0 : 1],
          a = put(g, l.from),
          b = swung(l.to, swing);
        g.rotation.y = Math.atan2(a[1] - b[1], b[0] - a[0]);
      }
      put(elbow, [inner.to[0], (inner.to[1] + outer.from[1]) / 2]);
      elbow.rotation.y = ASIDE * swing;
      // (the pin comes up out of the server's bracket before the arm swings)
      put(grip, inner.from, latch * 6 * (1 - swing));
      rack.position.z = mm(ARM.outer - d - way);
    },
  };
}
