// The drum fan of the indoor unit: as long as the unit, its thin curved blades in sections between discs. Air comes in through one side of it and goes out through
// the other. It turns round x.
import { BufferAttribute, BufferGeometry, CylinderGeometry, DoubleSide, Group, Mesh } from 'three';
import { mat, mm } from '@/features/board/render/three/rack/gear/parts';
import { place } from '@/core/render/three/geometry';
import { DRUM } from './plan';

const BLADES = 35,
  SECTIONS = 8,
  /** The points over a blade's section, and how far round it leans from its inner to its outer edge (rad). */
  POINTS = 4,
  LEAN = 0.2,
  INNER = 0.76;

/** The blades of one section, from x 0 to `long` (mm), the first one at the angle `from`. */
function section(long: number, from: number): BufferGeometry {
  const pos: number[] = [],
    index: number[] = [];
  for (let b = 0; b < BLADES; b++) {
    const a = from + (b / BLADES) * 2 * Math.PI,
      o = pos.length / 3;
    for (let k = 0; k < POINTS; k++) {
      const u = k / (POINTS - 1),
        r = DRUM.r * (INNER + (1 - INNER) * u),
        at = a + LEAN * u ** 1.8,
        [y, z] = [mm(r * Math.sin(at)), mm(r * Math.cos(at))];
      pos.push(0, y, z, mm(long), y, z);
      if (k > 0) {
        const p = o + 2 * k - 2;
        index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
      }
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The fan, turning round its own x. */
export function drumFan(): Group {
  const spin = new Group(),
    m = mat(0x95_9a_a3, { roughness: 0.42, side: DoubleSide }),
    { x0, x1, r } = DRUM,
    long = (x1 - x0) / SECTIONS;
  for (let k = 0; k <= SECTIONS; k++) {
    const disc = new CylinderGeometry(mm(r), mm(r), mm(2), 40, 1).rotateZ(Math.PI / 2),
      d = place(new Mesh(disc, m));
    d.position.x = mm(x0 + k * long);
    spin.add(d);
    if (k < SECTIONS) {
      const s = place(new Mesh(section(long, (k * Math.PI) / BLADES), m));
      s.position.x = mm(x0 + k * long);
      spin.add(s);
    }
  }
  spin.name = 'aircon drum';
  spin.position.set(0, mm(DRUM.y), mm(DRUM.z));
  return spin;
}
