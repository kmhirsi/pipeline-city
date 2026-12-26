// What stands in the city only for the sun: the shadow of a building or a tree is seen where the thing itself, or a side of it, is not
// (`seen.ts`). These meshes hold places alone (no colour, no normal: a tenth of a drawn one), and are in the scene only on a frame that draws
// the sun's map (`Sweep`, `sun`).
import { BufferAttribute, BufferGeometry, FrontSide, Mesh, MeshBasicMaterial } from 'three';
import type * as threeTypes from 'three';
import { Sweep, ballOf } from './sweep';

/** What the shadows are cast by: where each piece starts in the places (then the last one's end), and its ball. */
export interface CastRing {
  geometry: threeTypes.BufferGeometry;
  balls: threeTypes.Sphere[];
  at: number[];
}

/** Pieces of the city whose shadows are kept, in the order they come. */
export class Casters {
  private readonly parts: Float32Array[] = [];
  private readonly balls: threeTypes.Sphere[] = [];
  private readonly at = [0];

  /** One more piece: the triangles from vertex `from` to `to` of `pos`. */
  add(pos: Float32Array, from: number, to: number): void {
    this.parts.push(pos.slice(3 * from, 3 * to));
    this.balls.push(ballOf(pos, from, to));
    this.at.push((this.at.at(-1) ?? 0) + to - from);
  }

  /** All of them as one geometry; null when there are none. */
  ring(): CastRing | null {
    const { parts, balls, at } = this,
      all = new Float32Array(3 * (at.at(-1) ?? 0));
    if (all.length === 0) {
      return null;
    }
    for (const [i, p] of parts.entries()) {
      all.set(p, 3 * (at[i] ?? 0));
    }
    const geometry = new BufferGeometry().setAttribute('position', new BufferAttribute(all, 3));
    geometry.computeBoundingSphere();
    return { geometry, balls, at };
  }
}

/** `casterMesh` in place of `m` (one piece), a mesh that no eye sees: `m`'s own geometry goes. */
export function casterOf({ geometry, material }: threeTypes.Mesh): ReturnType<typeof casterMesh> {
  const whole = geometry.index ? geometry.toNonIndexed() : geometry,
    pos = whole.getAttribute('position').array,
    cast = new Casters();
  cast.add(Float32Array.from(pos), 0, pos.length / 3);
  geometry.dispose();
  const ring = cast.ring();
  if (!ring) {
    throw new Error('a caster with no triangles');
  }
  return casterMesh(ring, [material].flat()[0]?.side);
}

/** A mesh that casts its shadow and shows nothing, and its sweep. `side`: as the material of what it stands for. */
export function casterMesh(
  { geometry, balls, at }: CastRing,
  side: threeTypes.Side = FrontSide,
): { mesh: threeTypes.Mesh; sweep: Sweep } {
  const mesh = new Mesh<threeTypes.BufferGeometry, threeTypes.Material>(
    geometry,
    new MeshBasicMaterial({ colorWrite: false, depthWrite: false, side }),
  );
  mesh.castShadow = true;
  mesh.visible = false;
  return { mesh, sweep: new Sweep(balls, [{ mesh, at }], 'sun') };
}
