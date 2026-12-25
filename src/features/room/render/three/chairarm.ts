// The desk chair's armrests (chair3d.ts), as a task chair has them: a moulded strap bolted under the seat that bends up outside the seat's side
// as the height-adjust sleeve, the inner post out of its collar with the release button on its front, and a padded top with
// round edges, a little narrower at the back and falling a little at its ends. In the chair's frame: millimetres, y up from the floor, the
// sitter facing -z. The east arm is built; the west one mirrors it.
import { BoxGeometry, Mesh } from 'three';
import type * as threeTypes from 'three';
import { SEG, place } from '@/core/render/three/geometry';
import { MM, mix, smooth, sp, surface } from './chairkit';
import type * as kitTypes from './chairkit';

type P2 = kitTypes.P2;
type Frame = kitTypes.Frame;

/**
 * The strap: its depth's middle, its level run under the seat (start and end across, height), the bend's radius, the sleeve's middle across,
 * its half thickness and half depth on the level run, and the roundness of its section.
 */
const STRAP = { z: 30, x0: 100, x1: 225, y: 433, r: 45, x: 270, thick: 8, deep: 26, round: 0.45 } as const;
/** The bend's middle. */
const BEND: P2 = [STRAP.x1, STRAP.y + STRAP.r];
/**
 * Up the upright, from the bend: each height and the half thickness and half depth there. The sleeve, the collar at its mouth (a step out
 * and back, a millimetre round each edge), then the inner post up into the pad.
 */
const UPRIGHT = [
  [BEND[1], 14, 31],
  [540, 15, 32],
  [588, 15, 32],
  [590, 18, 35],
  [610, 18, 35],
  [612, 12, 23],
  [674, 12, 23],
] as const;
/**
 * The pad: its middle across and in depth, its foot's height, its thickness, its half width (front, back) and half length, the round of its
 * bottom and its top edge, and how much its ends fall.
 */
const PAD = { x: 268, z: 3, y: 670, h: 32, a: [34, 30], b: 125, bottom: 6, top: 12, fall: 3 } as const;

/** A station of the strap: its middle (x, y), its half thickness and half depth there. */
interface Station {
  at: P2;
  half: P2;
}

/** The strap's middle line, from inside the tilt box out, round the bend and up the upright. */
function line(): Station[] {
  const level: P2 = [STRAP.thick, STRAP.deep],
    [top] = UPRIGHT;
  const out: Station[] = [
    { at: [STRAP.x0, STRAP.y], half: level },
    { at: [STRAP.x1, STRAP.y], half: level },
  ];
  for (let i = 1; i <= 4; i++) {
    const f = (i / 5) * (Math.PI / 2),
      k = smooth(0, 1, i / 5);
    out.push({
      at: [BEND[0] + STRAP.r * Math.sin(f), BEND[1] - STRAP.r * Math.cos(f)],
      half: [mix(STRAP.thick, top[1], k), mix(STRAP.deep, top[2], k)],
    });
  }
  return [...out, ...UPRIGHT.map(([y, t, d]): Station => ({ at: [STRAP.x, y], half: [t, d] }))];
}

/** A station and the way out of its upper face, square to the line there (up on the level run, inward up the upright). */
type Placed = Station & { out: P2 };

/** The line's stations with their way out. */
function stations(): Placed[] {
  const pts = line();
  return pts.map(({ at, half }, i): Placed => {
    const a = pts[i - 1]?.at ?? at,
      b = pts[i + 1]?.at ?? at,
      l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { at, half, out: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] };
  });
}

/** The places round a section (the first again at the end): `round` 1 an ellipse, lower a box with round edges. */
const section = (n: number, round: number): P2[] =>
  Array.from({ length: n + 1 }, (_, j): P2 => {
    const f = -(j / n) * Math.PI * 2;
    return [sp(Math.cos(f), round), sp(Math.sin(f), round)];
  });

/** The strap in one moulding, for the side `s` (1 east, -1 west: the mirror's section turns the other way, so its faces still look out). */
function strap(s: number): threeTypes.BufferGeometry {
  return surface(stations(), section(SEG.part, STRAP.round), ({ at, out, half }, [a, u]) => {
    const d = u * half[0],
      w = a * s * half[1];
    return { p: [s * (at[0] + d * out[0]), at[1] + d * out[1], STRAP.z + w] };
  });
}

/** A ring of the pad: how far in from the outline (millimetres) and how high over its foot. */
type Ring = readonly [inset: number, y: number];

/** A quarter round of `n` steps: each step's share along it and across it (0 to 1). */
const quarter = (n: number): P2[] =>
  Array.from({ length: n + 1 }, (_, i): P2 => {
    const f = (i / n) * (Math.PI / 2);
    return [Math.sin(f), 1 - Math.cos(f)];
  });

/** The pad's rings, from the middle of its underside out, round the bottom edge, up the side, round the top edge and in to the top's middle. */
function rings(): Ring[] {
  const { a, h, bottom, top } = PAD,
    full = Math.max(...a);
  return [
    [full, 0],
    [bottom * 3, 0],
    ...quarter(1).map(([along, across]): Ring => [bottom * (1 - along), bottom * across]),
    ...quarter(3).map(([along, across]): Ring => [top * across, h - top + top * along]),
    [top + 7, h],
    [full, h],
  ];
}

/** The pad's point at the angle `t` round it on the ring `[inset, y]`, for the side `s`: narrower toward the back, its ends fallen. */
function padAt(s: number, t: number, [inset, y]: Ring): readonly [number, number, number] {
  const c = sp(Math.cos(t), 0.3),
    n = sp(Math.sin(t), 0.3),
    half = mix(PAD.a[0], PAD.a[1], (n + 1) / 2);
  const x = c * Math.max(0, half - inset),
    z = n * (PAD.b - inset),
    fall = PAD.fall * (z / PAD.b) ** 2 * (y / PAD.h);
  return [s * (PAD.x + x), PAD.y + y - fall, PAD.z + z];
}

/** The padded top for the side `s`. */
function pad(s: number): threeTypes.BufferGeometry {
  const around = Array.from({ length: SEG.post + 1 }, (_, j) => -s * (j / SEG.post) * Math.PI * 2);
  return surface(rings(), around, (ring, t) => ({ p: padAt(s, t, ring) }));
}

/** The release button on the sleeve's front, for the side `s`. */
function button(s: number, steel: threeTypes.Material): threeTypes.Mesh {
  const g = new BoxGeometry(14 * MM, 24 * MM, 6 * MM).translate(s * STRAP.x * MM, 562 * MM, (STRAP.z - 32) * MM);
  return place(new Mesh(g, steel));
}

/** One armrest, on the side `s`: the strap, sleeve and post in one moulding, the button and the pad. */
function armrest(s: number, { black, steel }: Frame): threeTypes.Mesh[] {
  return [place(new Mesh(strap(s), black)), button(s, steel), place(new Mesh(pad(s), black))];
}

/** Both armrests. */
export const armrests = (frame: Frame): threeTypes.Mesh[] => [...armrest(1, frame), ...armrest(-1, frame)];
