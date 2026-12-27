/* oxlint-disable import/max-dependencies -- one model: the frame out of the board's kits */
// The rack: an open frame of four posts with square holes, on levelling feet or on castors (docs/render/rack.md).
import { Group, ShapeGeometry } from 'three';
import type * as threeTypes from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SEG, post } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { badgeTex, screws, shapeOf, slab, tex } from '../casekit3d';
import { decal } from '../casekit/slabs';
import { xy } from '../driveshapes3d';
import { decalMat } from '../pcbmask3d';
import { RACK_BARS } from '@/features/room/render/three/backwall/lamplit';
import { castor } from '@/features/room/render/three/chair3d';
import { MM as CHAIR_MM } from '@/features/room/render/three/chairkit';
import { beside } from './beside';
import { block, face, mirrored } from './kit';
import type * as kitTypes from './kit';
import { WHEELS } from './roll';
import { BARS, HOLE, HOLES, RACK, UNIT, mm, rackHeight, unitY } from './plan';
import type * as planTypes from './plan';

type Plan = Pick<planTypes.RackPlan, 'units' | 'rail' | 'free' | 'castors'>;

const HALF = RACK.w / 2,
  /** A beam of the foot's and the head's ring: across, its foot over the floor, its top; the head's is as thick as what is over the last unit. */
  BEAM = { w: 30, y0: 14, y1: 52 },
  FEET = { r: 15, stem: 5, pad: 5 },
  /** The desk chair's castor at this share of its size: its wheels are 34 mm. The ring's beams lie over it. */
  CASTOR = 0.65,
  LOW = 41;
/** The foot of the posts and of the lower ring over the floor (mm). */
const footOf = (plan: Plan): number => (plan.castors ? LOW : BEAM.y0);

/** A post's flange with its square holes, its face at `z1` (mm); `side`: -1 west, 1 east. */
function flange(side: 1 | -1, { plan, z0, z1 }: { plan: Plan; z0: number; z1: number }, m: threeTypes.Material) {
  const { units } = plan,
    a = side * (HALF - RACK.flange),
    b = side * HALF,
    x0 = mm(Math.min(a, b)),
    x1 = mm(Math.max(a, b)),
    half = mm(HOLE.side / 2),
    cx = mm(side * HOLE.x);
  const holes = Array.from({ length: units }, (_, k) =>
    HOLES.map((h) => {
      const y = mm(unitY(k + 1) + h);
      return xy({ x0: cx - half, x1: cx + half, y0: y - half, y1: y + half }, 0);
    }),
  ).flat();
  const outline = xy({ x0, x1, y0: mm(footOf(plan)), y1: mm(rackHeight(units)) }, 0),
    shape = shapeOf(outline, holes),
    o = slab(shape, mm(z0), mm(z1), m);
  o.geometry.userData['low'] = faces(shape, mm(z1 - z0));
  return o;
}

/** A flange from afar: its two faces with their holes, no walls in the holes (a full rack has 432 of them), `deep` units apart. */
function faces(shape: threeTypes.Shape, deep: number): threeTypes.BufferGeometry {
  const front = new ShapeGeometry(shape).translate(0, 0, deep),
    back = new ShapeGeometry(shape).scale(1, 1, -1);
  // (a mirror turns the triangles round)
  back.index?.array.reverse();
  return mergeGeometries([front, back]);
}

/** The four posts: a flange with the holes and a web behind it. */
function posts(g: Group, plan: Plan, L: kitTypes.Looks): void {
  const { units, rail } = plan,
    { sheet, web } = RACK,
    y = [footOf(plan), rackHeight(units)] as const;
  for (const side of [-1, 1] as const) {
    g.add(flange(side, { plan, z0: rail - sheet, z1: rail }, L.coat), flange(side, { plan, z0: 0, z1: sheet }, L.coat));
    for (const z of [
      [rail - web, rail - sheet],
      [sheet, web],
    ] as const) {
      const w = { x: [HALF - sheet, HALF] as const, y, z };
      g.add(block(side > 0 ? w : mirrored(w), L.coat));
    }
  }
}

/** The ring of four beams between the posts, over `y` (mm). */
function ring(g: Group, { y, rail }: { y: readonly [number, number]; rail: number }, L: kitTypes.Looks): void {
  const { web } = RACK;
  const side = { x: [HALF - BEAM.w, HALF - RACK.sheet] as const, y, z: [web, rail - web] as const };
  g.add(block(side, L.coat, 1.5), block(mirrored(side), L.coat, 1.5));
  for (const z of [
    [RACK.sheet, BEAM.w],
    [rail - BEAM.w, rail - RACK.sheet],
  ] as const) {
    g.add(block({ x: [-HALF + RACK.sheet, HALF - RACK.sheet], y, z }, L.coat, 1.5));
  }
}

/** The four levelling feet: a rubber pad, a steel plate and its stem. */
function feet(g: Group, rail: number, L: kitTypes.Looks): void {
  const rubber = mat(0x13_15_18, { roughness: 0.9 });
  for (const x of [-HALF + BEAM.w / 2 + 2, HALF - BEAM.w / 2 - 2]) {
    for (const z of [BEAM.w / 2 + 2, rail - BEAM.w / 2 - 2]) {
      const at = { x: mm(x), z: mm(z) };
      g.add(
        post({ ...at, y: 0, r: mm(FEET.r), h: mm(FEET.pad), sides: SEG.disc }, rubber),
        post({ ...at, y: -mm(FEET.pad), r: mm(FEET.stem), h: mm(BEAM.y0 - FEET.pad), sides: SEG.part }, L.bright),
      );
    }
  }
}

/** The four castors of a rack that rolls, each a little turned, as they came to rest. */
function castors(g: Group): void {
  const black = mat(0x1d_1e_22, { roughness: 0.45 }),
    x = HALF - 26;
  for (const [i, [cx, cz]] of [
    [-x, WHEELS.rear],
    [x, WHEELS.rear],
    [-x, WHEELS.front],
    [x, WHEELS.front],
  ].entries()) {
    const c = castor(black);
    c.scale.setScalar((CASTOR * mm(1)) / CHAIR_MM);
    c.position.set(mm(cx ?? 0), 0, mm(cz ?? 0));
    c.rotation.y = 0.2 - 0.17 * i;
    g.add(c);
  }
}

/** The two light bars on the outside of the front posts: a slim channel, open to the front and to the middle, and its lens. A server comes out between them. */
function bars(g: Group, { units, rail }: Plan, L: kitTypes.Looks): void {
  const y = [BEAM.y1, rackHeight(units) - RACK.over] as const,
    { x } = BARS;
  for (const [at, m] of [
    [{ x: [HALF, HALF + 11], z: [rail - 22, rail + 3] }, L.coat],
    [{ x: [HALF + 8.6, HALF + 11], z: [rail + 3, rail + 12] }, L.coat],
    [{ x: [x - 1.5, x + 7], z: [rail + 3, rail + 11] }, RACK_BARS.glow],
  ] as const) {
    g.add(block({ ...at, y }, m, 0.8), block(mirrored({ ...at, y }), m, 0.8));
  }
}

/** The units' numbers down the front posts, printed beside the holes: the frame's own mark, which does not draw from afar (`farmarks.ts`). */
export function unitNumbers({ units, rail }: Plan): Group {
  const g = new Group(),
    W = 40,
    row = 256,
    map = tex(`rack-units-${units}`, W, row * units, (c, w, h) => {
      c.clearRect(0, 0, w, h);
      c.fillStyle = '#b9bac0';
      c.font = '600 34px "Segoe UI", "DejaVu Sans", sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      for (let u = 1; u <= units; u++) {
        c.fillText(String(u), w / 2, h - (u - 0.5) * row);
        c.fillRect(0, h - u * row, w, 5);
      }
    }),
    y = [RACK.foot, RACK.foot + units * UNIT] as const,
    // (between the flange's inner edge and the holes)
    x0 = HALF - RACK.flange + 0.2,
    m = decalMat(map, { cut: true, rough: 0.6 });
  g.add(decal(face([x0, x0 + 2.6], y), mm(rail) + 1, m), decal(face([-x0 - 2.6, -x0], y), mm(rail) + 1, m));
  return g;
}

/** The bolts that hold the rings to the posts, and the maker's badge on the foot's front beam. */
function trim(g: Group, plan: Plan, L: kitTypes.Looks): void {
  const { units, rail } = plan,
    top = rackHeight(units),
    spots = [-1, 1].flatMap((s) =>
      [(footOf(plan) + BEAM.y1) / 2, top - RACK.over / 2].map((y) => ({ x: mm(s * HOLE.x), y: mm(y), z: mm(rail) })),
    );
  g.add(screws(spots, 'z+', mm(5.5), L.satin));
  const map = badgeTex('rack', 512, 128, 'hako', '#c3c8d0', null, '#1d1e22', { h: 0.62 }),
    // (the castors' low beam has room for a smaller one)
    badge = plan.castors ? face([-18, 18], [42, 51]) : face([-34, 34], [24.5, 41.5]);
  g.add(decal(badge, mm(rail - RACK.sheet) + 1, decalMat(map, { metal: 0.35, rough: 0.55 })));
}

/** The rack of this plan, empty, without its units' numbers. */
export function rackFrame(plan: Plan, L: kitTypes.Looks): Group {
  const g = new Group();
  g.name = 'rack frame';
  const { units, rail } = plan,
    top = rackHeight(units);
  posts(g, plan, L);
  ring(g, { y: [footOf(plan), BEAM.y1], rail }, L);
  ring(g, { y: [top - RACK.over + 2, top], rail }, L);
  if (plan.castors) {
    castors(g);
  } else {
    feet(g, rail, L);
  }
  trim(g, plan, L);
  if (plan.free) {
    g.add(beside(L));
    bars(g, plan, L);
  }
  return g;
}
