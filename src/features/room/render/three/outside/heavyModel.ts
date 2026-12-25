// The heavies' geometry (`cars.ts`): a city bus and a box truck in one geometry, each vertex's form in `form` (0 the bus, 1 the truck), so
// one draw takes both (`carMaterial` keeps an instance's own form, by its `pick`). In a heavy's frame x runs along it (its front at +x), y
// up, z across; the kerb side is +z. Plain shapes of a generic city fleet: no maker's bus or truck.
import { CylinderGeometry } from 'three';
import type * as threeTypes from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEG } from '@/core/render/three/geometry';
import { must } from './carInstances';
import { Part, arch, box, extrude, merge } from './carModel';
import type * as carModelTypes from './carModel';
import { HEAVIES } from './traffic';

type Piece = carModelTypes.Piece;

/** A heavy's frame: half its length, half its width, its height (m). */
interface Frame {
  half: number;
  side: number;
  tall: number;
}

const frameOf = (i: number): Frame => {
  const { len, wide, tall } = HEAVIES[i] ?? HEAVIES[0];
  return { half: len / 2, side: wide / 2, tall };
};

/** The wheels at the axles' x, of radius `r`: a tyre and its rim at each side. */
function wheels(xs: readonly number[], r: number, side: number): Piece[] {
  const out: Piece[] = [];
  for (const x of xs) {
    for (const s of [-1, 1]) {
      const z = s * (side - 0.2);
      out.push(
        [new CylinderGeometry(r, r, 0.3, SEG.roundCap).rotateX(Math.PI / 2).translate(x, r, z), Part.Tyre],
        [new CylinderGeometry(r * 0.6, r * 0.6, 0.31, SEG.part).rotateX(Math.PI / 2).translate(x, r, z), Part.Rim],
      );
    }
  }
  return out;
}

/** The lamps at both ends: head lamps at the front at `head` (y from, to), tail lamps at the back at `tail` (y from, to), the plates: the back one's foot at `tail`'s third. */
function lamps(
  { half, side }: Frame,
  head: readonly [number, number],
  tail: readonly [number, number, number],
): Piece[] {
  const out: Piece[] = [];
  for (const s of [-1, 1]) {
    const [i, o] = [s * (side - 0.5), s * (side - 0.14)];
    out.push(
      [box([half - 0.02, head[0], i], [half + 0.025, head[1], o]), Part.Head],
      [box([-half - 0.025, tail[0], i], [-half + 0.02, tail[1], o]), Part.Tail],
    );
  }
  out.push(
    [box([half - 0.01, 0.32, -0.27], [half + 0.03, 0.44, 0.27]), Part.Plate],
    [box([-half - 0.03, tail[2], -0.27], [-half + 0.01, tail[2] + 0.12, 0.27]), Part.Plate],
  );
  return out;
}

/** The mirrors out at the front corners, at `y`. */
const mirrors = ({ half, side }: Frame, y: number): Piece[] =>
  [-1, 1].map((s) => [box([half - 0.35, y, s * side], [half - 0.22, y + 0.4, s * (side + 0.2)]), Part.Trim]);

/** The bus's body under its windows, its wheel arches cut, the stripe in its paint, the window band, the roof, the windscreen, the doors, its route sign. */
function busBody(f: Frame, [xf, xr]: readonly [number, number]): Piece[] {
  const { half, side, tall } = f,
    belt = 1.15,
    top = tall - 0.5,
    hub: [number, number, number] = [0.5, 0.6, 0.32];
  const lower: carModelTypes.Point[] = [
    [half - 0.08, 0.32],
    [half, 0.5],
    [half, belt],
    [-half, belt],
    [-half, 0.5],
    [-half + 0.08, 0.32],
    ...arch(xr, hub),
    ...arch(xf, hub),
  ];
  return [
    [extrude(lower, 2 * side, 0.08), Part.Panel],
    [box([-half - 0.01, belt - 0.05, -side - 0.01], [half + 0.01, belt + 0.07, side + 0.01]), Part.Paint],
    [box([-half + 0.2, belt + 0.07, -side + 0.03], [half - 0.02, top, side - 0.03]), Part.Window],
    [box([-half, belt, -side], [-half + 0.2, top, side]), Part.Panel],
    [box([-half, top, -side], [half, tall - 0.08, side]), Part.Panel],
    [box([-half + 0.1, tall - 0.08, -side + 0.08], [half - 0.1, tall, side - 0.08]), Part.Panel],
    [box([half - 0.03, 0.9, -side + 0.12], [half + 0.01, top - 0.05, side - 0.12]), Part.Glass],
    [box([half - 1.5, 0.36, side - 0.02], [half - 0.45, top - 0.05, side + 0.006]), Part.Glass],
    [box([-0.55, 0.36, side - 0.02], [0.55, top - 0.05, side + 0.006]), Part.Glass],
    [box([half - 0.02, top + 0.04, -0.9], [half + 0.03, tall - 0.14, 0.9]), Part.Led],
  ];
}

/** What the full fleet's bus has over the plain one: the pillars between its windows, the pod on its roof, its bumpers, its mirrors. */
function busExtras(f: Frame): Piece[] {
  const { half, side, tall } = f,
    out: Piece[] = [];
  for (let x = -half + 2.3; x < half - 2; x += 2.25) {
    if (Math.abs(x) > 0.75) {
      out.push([box([x - 0.06, 1.2, -side], [x + 0.06, tall - 0.5, side]), Part.Panel]);
    }
  }
  out.push(
    [box([-3.2, tall, -side + 0.35], [1.4, tall + 0.22, side - 0.35]), Part.Panel],
    [box([half - 0.05, 0.3, -side + 0.05], [half + 0.02, 0.5, side - 0.05]), Part.Trim],
    [box([-half - 0.02, 0.3, -side + 0.05], [-half + 0.05, 0.5, side - 0.05]), Part.Trim],
    ...mirrors(f, 1.9),
  );
  return out;
}

/** A city bus: a long body on two axles, a band of windows (its cabin lit at night), doors on the kerb side, a route sign. */
function busGeometry(fine: boolean): threeTypes.BufferGeometry {
  const f = frameOf(0),
    axles = [f.half - 2.65, -f.half + 3.3] as const;
  const pieces = [
    ...busBody(f, axles),
    ...wheels(axles, 0.5, f.side),
    ...lamps(f, [0.55, 0.78], [0.62, 1.05, 0.36]),
    ...(fine ? busExtras(f) : []),
  ];
  return merge(pieces, 0);
}

/** The truck's cab: its body to the belt line, the glass over it, the roof, the wall behind it. */
function truckCab({ half, side }: Frame, xf: number): Piece[] {
  const back = 1.7,
    belt = 1.5,
    hub: [number, number, number] = [0.48, 0.58, 0.45];
  const body: carModelTypes.Point[] = [
    [half - 0.05, 0.45],
    [half, 1.2],
    [half - 0.08, belt],
    [back, belt],
    [back, 0.45],
    ...arch(xf, hub),
  ];
  const glass: carModelTypes.Point[] = [
    [half - 0.1, belt],
    [half - 0.5, 2.7],
    [back + 0.05, 2.72],
    [back + 0.05, belt],
  ];
  return [
    [extrude(body, 2 * side, 0.07), Part.Paint],
    [extrude(glass, 2 * side - 0.16, 0.05), Part.Glass],
    [box([back, 2.66, -side + 0.06], [half - 0.45, 2.8, side - 0.06]), Part.Paint],
    [box([back - 0.15, 1, -side + 0.1], [back + 0.05, 2.72, side - 0.1]), Part.Trim],
  ];
}

/** The truck's box on its frame, its bumpers; the full fleet's: the line of its rear doors, its grille, its amber markers, its mirrors. */
function truckBox(f: Frame, fine: boolean): Piece[] {
  const { half, side, tall } = f,
    front = 1.55;
  const out: Piece[] = [
    [box([-half, 1, -side], [front, tall, side]), Part.Panel],
    [box([-half + 0.3, 0.45, -side + 0.35], [front + 0.2, 1, side - 0.35]), Part.Trim],
    [box([-half - 0.03, 0.4, -side + 0.1], [-half + 0.2, 0.6, side - 0.1]), Part.Trim],
    // (the plate the tail lamps are on, and the front bumper)
    [box([-half, 0.6, -side + 0.06], [-half + 0.1, 1, side - 0.06]), Part.Trim],
    [box([half - 0.12, 0.3, -side + 0.04], [half + 0.02, 0.58, side - 0.04]), Part.Trim],
  ];
  if (!fine) {
    return out;
  }
  out.push(
    [box([-half - 0.012, 1.05, -0.02], [-half, tall - 0.05, 0.02]), Part.Trim],
    [box([half - 0.1, 0.7, -0.62], [half + 0.012, 1.08, 0.62]), Part.Trim],
    ...mirrors(f, 1.7),
  );
  for (const s of [-1, 1]) {
    for (const x of [-half + 0.1, front - 0.1]) {
      out.push([box([x - 0.08, tall - 0.12, s * side - 0.012], [x + 0.08, tall - 0.04, s * side + 0.012]), Part.Led]);
    }
  }
  return out;
}

/** A box truck: a cab in its paint ahead of an off-white box on two axles. */
function truckGeometry(fine: boolean): threeTypes.BufferGeometry {
  const f = frameOf(1),
    axles = [f.half - 1.3, -f.half + 1.7] as const;
  const pieces = [
    ...truckCab(f, axles[0]),
    ...truckBox(f, fine),
    ...wheels(axles, 0.48, f.side),
    ...lamps(f, [0.66, 0.88], [0.72, 0.95, 0.76]),
  ];
  return merge(pieces, 1);
}

/** The heavies' one geometry: the bus (form 0) and the truck (form 1). `fine`: with the full fleet's extras. */
export function heavyGeometry(fine = false): threeTypes.BufferGeometry {
  const parts = [busGeometry(fine), truckGeometry(fine)];
  const g = must(mergeGeometries(parts));
  for (const p of parts) {
    p.dispose();
  }
  return g;
}
