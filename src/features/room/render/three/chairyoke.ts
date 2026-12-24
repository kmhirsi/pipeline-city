// The desk chair's yoke (chair3d.ts): what carries the back. One moulded strap: out of the tilt box under the seat, back and up in a bend
// behind the seat, then a little wider as a plate that lies on the back's rear face and is bolted to it. A hinge barrel sits across the
// bend (the back tilts on it), with a steel cap at each end; the back's height knob is on the strap's side. In the chair's frame:
// millimetres, y up from the floor, the sitter facing -z.
import { Mesh } from 'three';
import type * as threeTypes from 'three';
import { SEG, place } from '@/core/render/three/geometry';
import { BACK, rearAt } from './chairback';
import { can, mix, smooth, sp, surface } from './chairkit';
import type * as kitTypes from './chairkit';

type P2 = kitTypes.P2;

/**
 * The bar: its height under the seat, where it starts inside the tilt box, the height of the bend's middle and the bend's radius, its half
 * width and its half thickness, the roundness of its section, and the heights it thins to the plate between (under the cushion).
 */
const BAR = { y: 425, z: 70, bend: 487, r: 62, w: 42, d: 13, round: 0.55, thins: [505, 592] } as const;
/**
 * The plate: the heights above the floor it starts and ends at, its half width at its top, its half thickness, the radius of its top's two
 * corners, the height its top edge thins over, how deep it sits in the cushion, and where the bar starts to follow the back's face.
 */
const PLATE = { from: 604, to: 850, w: 39, d: 8, corner: 24, lip: 14, embed: 4.5, on: [585, 630] } as const;
/** The share of the plate's length its top's corners take. */
const CAP = PLATE.corner / (PLATE.to - PLATE.from);
/** The hinge barrel across the bend: its place on the bend (radians from the bar's level run), its radius and its half length. */
const HINGE = { at: 0.8, r: 23, half: 56 } as const;
/** The plate's bolts, east side: across and above the floor. The west side mirrors them. */
const BOLTS = [
  [25, 676],
  [24, 806],
] as const;

/** The plate's share at the height `y`: 0 where it starts (and under it), 1 at its top. */
const share = (y: number): number => Math.min(1, Math.max(0, (y - PLATE.from) / (PLATE.to - PLATE.from)));
/** A quarter round's fall: 0 until `from`, then round to `r` at `from + r`. */
const fall = (from: number, r: number, y: number): number => {
  const up = Math.min(r, Math.max(0, y - from));
  return r - Math.sqrt(r * r - up * up);
};
/** The yoke's half width at the height `y` (the bar's under the plate): it narrows a little up the plate, whose top has two round corners. */
const halfWidth = (y: number): number => mix(BAR.w, PLATE.w, share(y)) - fall(PLATE.to - PLATE.corner, PLATE.corner, y);
/** The yoke's half thickness at the height `y`: the bar thins to the plate, whose top edge thins to nothing, in a round. */
const halfThick = (y: number): number =>
  mix(BAR.d, PLATE.d, smooth(BAR.thins[0], BAR.thins[1], y)) *
  (1 - fall(PLATE.to - PLATE.lip, PLATE.lip, y) / PLATE.lip);
/** The depth of the back's rear face at its middle, from the plate's foot (0) to its top (1). */
const REAR = [rearAt(0, PLATE.from - BACK.y), rearAt(0, PLATE.to - BACK.y)] as const;
/**
 * The depth of the yoke's middle line at the height `y`, from the bend up: one straight line, the plate's under face sunk `embed` into
 * the back's rear face (that face is straight there to a few millimetres, `chairback.ts`). A line that followed the face waved with it.
 */
const lineZ = (y: number): number =>
  mix(REAR[0], REAR[1], (y - PLATE.from) / (PLATE.to - PLATE.from)) - PLATE.embed + Math.min(PLATE.d, halfThick(y));
/** The bend's middle, in depth: the bend ends on the line. */
const BEND_Z = lineZ(BAR.bend) - BAR.r;
/** How far the yoke's section bends at `x` across to lie on the back's rear face, at the height `y`. */
function lies(x: number, y: number): number {
  const h = y - BACK.y;
  return smooth(PLATE.on[0], PLATE.on[1], y) * (rearAt(x, h) - rearAt(0, h));
}

/** The yoke's middle line, from the tilt box to the plate's top: (y, z) of each station, closer where it bends and where the top rounds off. */
function line(): P2[] {
  const out: P2[] = [
    [BAR.y, BAR.z],
    [BAR.y, mix(BAR.z, BEND_Z, 0.5)],
  ];
  for (let i = 0; i <= 6; i++) {
    const f = (i / 6) * (Math.PI / 2);
    out.push([BAR.bend - BAR.r * Math.cos(f), BEND_Z + BAR.r * Math.sin(f)]);
  }
  for (const f of [0.2, 0.4, 0.6, 0.8]) {
    const y = mix(BAR.bend, PLATE.from, f);
    out.push([y, lineZ(y)]);
  }
  const flat = [0, 0.08, 0.16, 0.24, 0.4, 0.56, 0.72, 1 - CAP],
    cap = [1, 2, 3, 4, 5, 6, 7].map((i) => 1 - CAP + CAP * Math.sin((i / 7) * (Math.PI / 2)));
  for (const q of [...flat, ...cap]) {
    const y = mix(PLATE.from, PLATE.to, q);
    out.push([y, lineZ(y)]);
  }
  return out;
}

/** A station of the yoke: its middle (y, z) and the way out of its upper face there (y, z). */
interface Station {
  at: P2;
  out: P2;
}

/** The line's stations: the way out of each is square to the line there (down under the seat, to the rear up the back). */
function stations(): Station[] {
  const pts = line();
  return pts.map((at, i) => {
    const a = pts[i - 1] ?? at,
      b = pts[i + 1] ?? at,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { at, out: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] };
  });
}

/** The section's places round the bar (the first again at the end), each across (-1 to 1) and out of it (-1 to 1): a box with wide round edges. */
const SECTION = Array.from({ length: SEG.post + 1 }, (_, j): P2 => {
  const f = -(j / SEG.post) * Math.PI * 2;
  return [sp(Math.cos(f), BAR.round), sp(Math.sin(f), BAR.round)];
});

/** The bar and its plate as one moulding. Where it lies on the back its section bends with the back's rear face. */
function moulding(): threeTypes.BufferGeometry {
  return surface(stations(), SECTION, ({ at: [y, z], out }, [a, u]) => {
    const x = a * halfWidth(y),
      d = u * halfThick(y);
    return { p: [x, y + d * out[0], z + d * out[1] + lies(x, y)] };
  });
}

/** The depth of the plate's upper face at (x, y): a bolt's head sits here. */
function faceZ(x: number, y: number): number {
  const a = Math.abs(x) / halfWidth(y),
    up = (1 - a ** (2 / BAR.round)) ** (BAR.round / 2);
  return lineZ(y) + halfThick(y) * up + lies(x, y);
}

/** The yoke: the moulding, the hinge barrel across its bend with its steel caps, the plate's four bolts, the height knob. */
export function yoke({ black, steel }: kitTypes.Frame): threeTypes.Object3D[] {
  const hy = BAR.bend - BAR.r * Math.cos(HINGE.at),
    hz = BEND_Z + BAR.r * Math.sin(HINGE.at),
    parts: threeTypes.Object3D[] = [
      place(new Mesh(moulding(), black)),
      can([0, hy, hz], [HINGE.r, HINGE.half * 2], { m: black, axis: 'x', sides: SEG.canister }),
    ];
  for (const s of [-1, 1]) {
    parts.push(can([s * (HINGE.half + 1.5), hy, hz], [HINGE.r - 8, 5], { m: steel, axis: 'x', sides: SEG.disc }));
    for (const [x, y] of BOLTS) {
      parts.push(can([s * x, y, faceZ(x, y)], [5.5, 4], { m: steel, axis: 'z', sides: SEG.part }));
    }
  }
  // (the height knob on the bar's east side, between the seat and the cushion: a stem and a grip)
  const ky = 560,
    kz = lineZ(ky);
  parts.push(
    can([BAR.w + 5, ky, kz], [5, 14], { m: steel, axis: 'x', sides: SEG.smallDisc }),
    can([BAR.w + 21, ky, kz], [15, 20], { m: black, axis: 'x', sides: SEG.knob }),
  );
  return parts;
}
