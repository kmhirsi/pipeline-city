// The geometry of a far PC's body (`model.ts`): what the shape's job gives, packed for the card.
import { BufferAttribute, BufferGeometry } from 'three';
import { at, signOf } from './shape/types';
import type * as shapeTypes from './shape/types';

/** The body's geometry: its corners in a few bytes each. */
export function bodyGeometry(s: shapeTypes.ShapeOut, rotors: readonly shapeTypes.ShapeRotor[]): BufferGeometry {
  const g = new BufferGeometry(),
    n = s.pos.length / 3,
    hub = new Float32Array(4 * n);
  for (let i = 0; i < n; i++) {
    const rotor = rotors[at(s.kind, 4 * i + 3) - 1];
    if (rotor) {
      hub.set([...rotor.mid, signOf(rotor.way)], 4 * i);
    }
  }
  // (fins have no rotor: the place of its hub tells of them)
  for (const { first, count, fins } of s.combs) {
    for (let i = first; i < first + count; i++) {
      hub.set(fins, 4 * i);
    }
  }
  g.setAttribute('position', new BufferAttribute(s.pos, 3));
  g.setAttribute('normal', new BufferAttribute(s.normal, 3, true));
  g.setAttribute(
    'aUv',
    new BufferAttribute(
      Uint16Array.from(s.uv, (v) => Math.round(v * 65_535)),
      2,
      true,
    ),
  );
  g.setAttribute('aKind', new BufferAttribute(s.kind, 4));
  g.setAttribute('aHub', new BufferAttribute(hub, 4));
  g.setIndex(new BufferAttribute(n < 65_536 ? Uint16Array.from(s.index) : s.index, 1));
  return g;
}
