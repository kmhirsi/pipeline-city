// The desk chair's seat pad (chair3d.ts): moulded foam under a woven cover, as a task chair has it. Thick, with a wide round at its top edge,
// its top dished a little under the sitter and falling away at the front (the waterfall edge), and a piped seam where the top panel meets the
// side band. In the chair's frame: room units, y up from the floor, the sitter facing -z.
import { BufferGeometry, Float32BufferAttribute, Group, Mesh } from 'three';
import type * as threeTypes from 'three';
import { kept, tube } from '@/core/render/three/geometry';
import { cloth } from '@/core/render/three/materials';
import { woven } from './furniture/textures';

/** Room units per millimetre. */
const MM = 18.7;
/** The pad in millimetres: half its width and its depth, its thickness, the round of its top and its bottom edge, its base above the floor. */
const PAD = { a: 245, b: 235, h: 78, top: 28, bottom: 10, base: 467 };
/** The top's dish under the sitter and its fall at the front edge (millimetres). */
const DISH = 6,
  FALL = 16;
/** Millimetres of cloth a tile of the weave, the tiles round the side band, and the pad's columns round. */
const TILE = 130,
  BAND_TILES = 14,
  AROUND = 56;
/** The shorter half: a ring's round is this share of it. */
const HALF = Math.min(PAD.a, PAD.b);

/** A ring of the pad: the outline drawn in to `k` of itself, `y` millimetres above the base. */
type Ring = readonly [k: number, y: number];
/** A point in millimetres. */
type P3 = readonly [number, number, number];

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** The outline at column `j`: a rounded square, a little narrower at the back; x and z. The columns start at the back's middle. */
function outline(j: number): [number, number] {
  const t = Math.PI / 2 + (j / AROUND) * Math.PI * 2,
    c = Math.cos(t),
    s = Math.sin(t),
    z = Math.sign(s) * Math.abs(s) ** 0.4 * PAD.b;
  return [Math.sign(c) * Math.abs(c) ** 0.4 * PAD.a * (0.97 - 0.03 * (z / PAD.b)), z];
}

/** The pad's point at column `j` of a ring: the top dished toward its middle, and the front fallen, more the higher the ring. */
function at(j: number, [k, y]: Ring): P3 {
  const [ox, oz] = outline(j),
    z = oz * k;
  const dish = y >= PAD.h ? DISH * (1 - (k / (1 - PAD.top / HALF)) ** 2) : 0,
    fall = FALL * smooth(0.3, 1, -z / PAD.b) * (y / PAD.h);
  return [ox * k, PAD.base + y - dish - fall, z];
}

/** A quarter round of radius `r` in `n` steps: each step's share of `r` along (0 to 1) and across (0 to 1). */
const quarter = (n: number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i): [number, number] => {
    const f = (i / n) * (Math.PI / 2);
    return [Math.sin(f), 1 - Math.cos(f)];
  });

/** The side band's rings, from under the pad up to the seam: the bottom edge's round, then the side. */
const band = (): Ring[] => [
  [0.9, 0],
  ...quarter(3).map(([along, across]): Ring => [1 - (PAD.bottom / HALF) * (1 - along), PAD.bottom * across]),
  [1, PAD.h - PAD.top],
];

/** The top panel's rings, from the seam in to the middle: the top edge's round, then the top. */
const panel = (): Ring[] => [
  ...quarter(6).map(([along, across]): Ring => [1 - (PAD.top / HALF) * across, PAD.h - PAD.top + PAD.top * along]),
  [0.7, PAD.h],
  [0.45, PAD.h],
  [0.2, PAD.h],
  [0, PAD.h],
];

/**
 * The surface through `rings`, with one column more than `AROUND` so the cloth closes at the back. `place` gives a point's place on the cloth
 * (millimetres) from the point and its column.
 */
function loft(rings: readonly Ring[], place: (p: P3, j: number) => [number, number]): BufferGeometry {
  const pos: number[] = [],
    uv: number[] = [],
    index: number[] = [],
    cols = AROUND + 1;
  for (const ring of rings) {
    for (let j = 0; j < cols; j++) {
      const p = at(j, ring),
        [u, v] = place(p, j);
      pos.push(p[0] * MM, p[1] * MM, p[2] * MM);
      uv.push(u / TILE, v / TILE);
    }
  }
  for (let r = 0; r + 1 < rings.length; r++) {
    for (let j = 0; j < AROUND; j++) {
      const a = r * cols + j,
        b = a + cols;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // (the first and the last column are one line of the cloth: one normal for both, or the light shows the join)
  const n = g.getAttribute('normal');
  for (let r = 0; r < rings.length; r++) {
    const a = r * cols,
      b = a + AROUND,
      x = n.getX(a) + n.getX(b),
      y = n.getY(a) + n.getY(b),
      z = n.getZ(a) + n.getZ(b),
      l = Math.hypot(x, y, z) || 1;
    n.setXYZ(a, x / l, y / l, z / l);
    n.setXYZ(b, x / l, y / l, z / l);
  }
  return g;
}

/** `m` casts shadows and takes them. */
function shade<T extends threeTypes.Object3D>(m: T): T {
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** The seat's weave. */
const seatWeave = kept(() => woven('#4c4f55', { repeat: [1, 1] }));

/** The seat pad: its side band, its top panel and the piped seam between them, in one cloth. */
export function seatPad(): Group {
  const m = cloth(0xff_ff_ff, { ...seatWeave(), sheenColor: 0x6a_6c_70 });
  const seam: Ring = [1.004, PAD.h - PAD.top];
  const pipe = Array.from({ length: AROUND + 1 }, (_, j): [number, number, number] => {
    const p = at(j, seam);
    return [p[0] * MM, p[1] * MM, p[2] * MM];
  });
  const side = loft(band(), (p, j) => [(j / AROUND) * BAND_TILES * TILE, p[1]]),
    top = loft(panel(), (p) => [p[0], p[2]]);
  const g = new Group();
  g.add(
    shade(new Mesh(side, m)),
    shade(new Mesh(top, m)),
    shade(tube(pipe, { r: 2.6 * MM, sides: 6, segs: AROUND * 2 }, m)),
  );
  return g;
}
