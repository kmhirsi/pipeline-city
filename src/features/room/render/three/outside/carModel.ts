/* oxlint-disable unicorn/no-array-fill-with-reference-type -- a typed array takes a number, the part's code */
// The cars' geometries (`cars.ts`): a hatchback, a saloon and an estate, and the far box. A model is one geometry whose vertices know their
// part, which `carMaterial` paints. In a car's frame x runs along it (its front at +x), y up, z across.
import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector2 } from 'three';
import type * as threeTypes from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEG } from '@/core/render/three/geometry';
import { attribute, must } from './carInstances';
import { MODELS } from './traffic';

/** A wheel's radius and its arch's, the sill's height (m). */
const WHEEL = 0.32,
  ARCH = 0.39,
  SILL = 0.2;
/** A car's width, and its belt line's height (m); the far box's, and a small car's. */
const WIDTH = 1.78,
  BELT = 0.94;

type Tail = (typeof MODELS)[number]['tail'];
/** By a model's tail: its height, how far ahead of its rear end its roof ends, its bonnet's length, its width and its belt line's height (m). */
const HEIGHT: Record<Tail, number> = { hatch: 1.47, boot: 1.43, estate: 1.5, suv: 1.74, cab: 1.45, van: 1.98 },
  ROOF_BACK: Record<Tail, number> = { hatch: 0.5, boot: 1.32, estate: 0.24, suv: 0.22, cab: 1.32, van: 0.08 },
  HOOD: Record<Tail, number> = { hatch: 0.98, boot: 1.12, estate: 1.12, suv: 1.2, cab: 1.12, van: 0.78 },
  WIDE: Record<Tail, number> = { hatch: WIDTH, boot: WIDTH, estate: WIDTH, suv: 1.92, cab: WIDTH, van: 1.96 },
  BELTS: Record<Tail, number> = { hatch: BELT, boot: BELT, estate: BELT, suv: 1.08, cab: BELT, van: 1.14 };

/**
 * A vertex's part (`carMaterial.ts` paints by it). `Cab`: a cab's own yellow, whatever the car's paint; `Sign`: its roof sign, lit at night.
 * A heavy's (`heavyModel.ts`): `Panel` its off-white body, `Window` a bus's side glass (its cabin lit at night), `Led` its route sign and markers.
 */
export enum Part {
  Paint = 0,
  Glass = 1,
  Tyre = 2,
  Rim = 3,
  Head = 4,
  Tail = 5,
  Plate = 6,
  Trim = 7,
  Cab = 8,
  Sign = 9,
  Panel = 10,
  Window = 11,
  Led = 12,
}

export type Piece = [threeTypes.BufferGeometry, Part];
export type Point = readonly [number, number];
type Corner = readonly [number, number, number];

/** What a model's pieces are placed by: its tail, half its length, its height, its bonnet's length, its width, its belt line and that against a small car's (`k`), its paint's part. */
interface Body {
  tail: Tail;
  half: number;
  height: number;
  hood: number;
  w: number;
  belt: number;
  k: number;
  paint: Part;
}

/** Whether a tail has a boot's deck behind its rear screen. */
const decked = (tail: Tail): boolean => tail === 'boot' || tail === 'cab';
/** Whether a tail's roof runs to its rear end. */
const long = (tail: Tail): boolean => tail === 'estate' || tail === 'suv' || tail === 'van';

/** A shape of (x, y) points, extruded `w` wide across z about the middle, its edges rounded by `round`. */
export function extrude(pts: readonly Point[], w: number, round: number): threeTypes.BufferGeometry {
  const g = new ExtrudeGeometry(new Shape(pts.map(([x, y]) => new Vector2(x, y))), {
    depth: w - 2 * round,
    bevelEnabled: true,
    bevelThickness: round,
    bevelSize: round,
    bevelOffset: -round,
    bevelSegments: SEG.carBevel,
    curveSegments: SEG.carCurve,
  });
  return g.translate(0, 0, -(w - 2 * round) / 2);
}

/** A box between two corners. */
export const box = ([x0, y0, z0]: Corner, [x1, y1, z1]: Corner): threeTypes.BufferGeometry =>
  new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)).translate(
    (x0 + x1) / 2,
    (y0 + y1) / 2,
    (z0 + z1) / 2,
  );

/**
 * The arc over a wheel at x, from its back to its front (the body's lower edge runs that way): over a wheel of radius `wheel`, an arch of
 * `r`, from a sill at `sill` (a car's, by default).
 */
export function arch(x: number, [wheel, r, sill]: Corner = [WHEEL, ARCH, SILL]): [number, number][] {
  const out: [number, number][] = [[x - r, sill]];
  for (let i = 0; i <= SEG.wheelArch; i++) {
    const a = Math.PI - (i / SEG.wheelArch) * Math.PI;
    out.push([x + Math.cos(a) * r, wheel + Math.sin(a) * r]);
  }
  out.push([x + r, sill]);
  return out;
}

/** Pieces into one geometry, each vertex's part in `part`, its form in `form` (a heavy's: 0 the bus, 1 the truck; a car's 0). */
export function merge(pieces: Piece[], form = 0): threeTypes.BufferGeometry {
  return must(
    mergeGeometries(
      pieces.map(([g, p]) => {
        const n = g.index ? g.toNonIndexed() : g;
        n.deleteAttribute('uv');
        n.clearGroups();
        const { count } = attribute(n, 'position'),
          parts = new Float32Array(count).fill(p);
        n.setAttribute('form', new Float32BufferAttribute(new Float32Array(count).fill(form), 1));
        return n.setAttribute('part', new Float32BufferAttribute(parts, 1));
      }),
    ),
  );
}

/** The axles' x: front and back. */
const axles = ({ tail, half }: Body): [number, number] => [half - 0.86, -half + (long(tail) ? 0.92 : 0.8)];

/** The body to the belt line: the nose, the bonnet, the boot (a saloon's deck stands a little higher), the tail, the sills over the wheels. */
function shell(b: Body): Piece {
  const { half, hood, belt, k } = b,
    [xf, xr] = axles(b);
  const deck: [number, number][] = decked(b.tail)
    ? [
        [-half + 1, belt + 0.03],
        [-half + 0.16, belt + 0.01],
      ]
    : [[-half + 0.2, belt]];
  const side: Point[] = [
    [half - 0.2, SILL],
    [half - 0.02, 0.3],
    [half, 0.5 * k],
    [half - 0.07, 0.68 * k],
    [half - Math.min(0.45, hood * 0.5), 0.8 * k],
    [half - hood, belt + 0.02],
    ...deck,
    [-half + 0.03, belt - 0.12],
    [-half, 0.5 * k],
    [-half + 0.05, 0.3],
    [-half + 0.22, SILL],
    ...arch(xr),
    ...arch(xf),
  ];
  return [extrude(side, b.w, 0.06), b.paint];
}

/** How far back the windscreen leans (m), where it is not 0.8. */
const SCREEN: Partial<Record<Tail, number>> = { hatch: 0.72, van: 0.5 };

/** The glasshouse, set in from the sides (the windscreen, the roof's line, the rear screen or the tailgate), the roof, the pillar, the mirrors. */
function glasshouse({ tail, half, height: H, hood, w, belt, paint }: Body): Piece[] {
  const fx = half - hood + 0.04,
    rf = fx - (SCREEN[tail] ?? 0.8),
    rb = -half + ROOF_BACK[tail];
  const rear = long(tail) ? 0.07 : 0.12;
  const back: [number, number][] = decked(tail) ? [[-half + 1.02, belt + 0.03]] : [[-half + rear, belt + 0.08]];
  const Wc = w - 0.24;
  const glass: Point[] = [[fx, belt], [rf, H - 0.04], [rb, H - 0.05], ...back, [fx - 0.2, belt]];
  const bx = tail === 'van' ? rf - 1.05 : (rf + rb) / 2 + 0.12;
  // the roof in the paint over the glass, the pillar between the doors, the mirrors
  const out: Piece[] = [
    [extrude(glass, Wc, 0.05), Part.Glass],
    [box([rf - 0.1, H - 0.07, -Wc / 2 - 0.02], [rb + 0.06, H + 0.005, Wc / 2 + 0.02]), paint],
    [box([bx - 0.06, belt, -Wc / 2 - 0.012], [bx + 0.06, H - 0.06, Wc / 2 + 0.012]), Part.Trim],
  ];
  for (const s of [-1, 1]) {
    const mirror = box([fx - 0.2, belt + 0.06, s * (w / 2 - 0.02)], [fx - 0.06, belt + 0.17, s * (w / 2 + 0.13)]);
    out.push([mirror, paint]);
  }
  return out;
}

/**
 * What the full fleet's models have over the plain ones: the bumpers' dark lower edge, the sills; an estate's and an off-roader's roof rails; a
 * van's closed sides behind its cab; a cab's roof sign.
 */
function extras({ tail, half, height: H, w, belt, paint }: Body): Piece[] {
  const Wc = w - 0.24,
    out: Piece[] = [
      [box([half - 0.2, 0.19, -w / 2 + 0.12], [half + 0.012, 0.33, w / 2 - 0.12]), Part.Trim],
      [box([-half - 0.012, 0.19, -w / 2 + 0.12], [-half + 0.22, 0.33, w / 2 - 0.12]), Part.Trim],
    ];
  if (tail === 'estate' || tail === 'suv') {
    for (const s of [-1, 1]) {
      out.push([box([-half + 0.5, H, s * (Wc / 2 - 0.1)], [half - 2.1, H + 0.05, s * (Wc / 2 - 0.04)]), Part.Trim]);
    }
  }
  if (tail === 'van') {
    out.push([box([-half + 0.05, belt - 0.02, -Wc / 2 - 0.03], [half - 2.3, H - 0.03, Wc / 2 + 0.03]), paint]);
  }
  if (tail === 'cab') {
    out.push([box([-0.32, H, -0.3], [-0.1, H + 0.15, 0.3]), Part.Sign]);
  }
  return out;
}

/** The wheels: a tyre and its rim at each corner. */
function wheels(b: Body): Piece[] {
  const out: Piece[] = [];
  for (const x of axles(b)) {
    for (const s of [-1, 1]) {
      const z = s * (b.w / 2 - 0.15);
      out.push(
        [new CylinderGeometry(WHEEL, WHEEL, 0.21, SEG.roundCap).rotateX(Math.PI / 2).translate(x, WHEEL, z), Part.Tyre],
        [new CylinderGeometry(0.2, 0.2, 0.216, SEG.part).rotateX(Math.PI / 2).translate(x, WHEEL, z), Part.Rim],
      );
    }
  }
  return out;
}

/** The front's lamps, grille and plate; the tail's lamps and plate. */
function ends({ half, w, k }: Body): Piece[] {
  const out: Piece[] = [];
  for (const s of [-1, 1]) {
    out.push(
      [box([half - 0.14, 0.58 * k, s * (w / 2 - 0.44)], [half - 0.02, 0.68 * k, s * (w / 2 - 0.1)]), Part.Head],
      [box([-half - 0.004, 0.74 * k, s * (w / 2 - 0.4)], [-half + 0.1, 0.87 * k, s * (w / 2 - 0.09)]), Part.Tail],
    );
  }
  out.push(
    [box([half - 0.06, 0.4, -0.42], [half + 0.006, 0.56, 0.42]), Part.Trim],
    [box([half - 0.01, 0.29, -0.26], [half + 0.014, 0.4, 0.26]), Part.Plate],
    [box([-half - 0.012, 0.46, -0.26], [-half + 0.03, 0.57, 0.26]), Part.Plate],
  );
  return out;
}

/** A model's geometry (`MODELS`), in its frame, on the road at y = 0. `fine`: with the full fleet's extras (bumpers, rails, a cab's sign). */
export function carGeometry(model: number, fine = false): threeTypes.BufferGeometry {
  const { tail, len } = must(MODELS[model]),
    belt = BELTS[tail];
  const body: Body = {
    tail,
    half: len / 2,
    height: HEIGHT[tail],
    hood: HOOD[tail],
    w: WIDE[tail],
    belt,
    k: belt / BELT,
    paint: tail === 'cab' ? Part.Cab : Part.Paint,
  };
  return merge([shell(body), ...glasshouse(body), ...wheels(body), ...ends(body), ...(fine ? extras(body) : [])]);
}

/** The far model: the body and the glasshouse as boxes, the lamps as plates on its ends (a car of 4.5 m). */
export function farGeometry(): threeTypes.BufferGeometry {
  const h = 2.25;
  const out: Piece[] = [
    [box([-h, 0.2, -WIDTH / 2], [h, 0.92, WIDTH / 2]), Part.Paint],
    [box([-h + 0.6, 0.92, -WIDTH / 2 + 0.1], [h - 1.1, 1.42, WIDTH / 2 - 0.1]), Part.Glass],
  ];
  for (const s of [-1, 1]) {
    out.push(
      [box([h, 0.56, s * 0.85 - 0.18], [h + 0.02, 0.7, s * 0.85 + 0.18]), Part.Head],
      [box([-h - 0.02, 0.72, s * 0.8 - 0.2], [-h, 0.86, s * 0.8 + 0.2]), Part.Tail],
    );
  }
  return merge(out);
}
