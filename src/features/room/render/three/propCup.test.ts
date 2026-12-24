import { describe, expect, it } from 'vitest';
import { Box3, CylinderGeometry, LatheGeometry, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { COASTER_T } from './propCoaster';
import { teaCup } from './propCup';
import { MM } from './propUnits';

/** The desk top's layout y (down), and the cup's spot on it. */
const DESK = 6860,
  SPOT = [-4700, 6400] as const;

interface Part {
  mesh: threeTypes.Mesh;
  box: Box3;
  size: Vector3;
}

type Kind = typeof LatheGeometry | typeof CylinderGeometry | typeof PlaneGeometry;

const isMesh = (o: threeTypes.Object3D): o is threeTypes.Mesh => o instanceof Mesh;

/** The cup's meshes whose geometry is a `kind`, each with its box in the world (of its points: the cup is turned), the highest first. */
function parts(kind: Kind): Part[] {
  const { root } = teaCup(SPOT[0], DESK, SPOT[1]);
  root.updateMatrixWorld(true);
  const out: Part[] = [];
  root.traverse((o) => {
    if (isMesh(o) && o.geometry instanceof kind) {
      const box = new Box3().setFromObject(o, true);
      out.push({ mesh: o, box, size: box.getSize(new Vector3()) });
    }
  });
  return out.toSorted((a, b) => b.box.max.y - a.box.max.y);
}

/** The `i`-th of the cup's meshes of a `kind`, the highest first; fails when it is missing. */
function part(kind: Kind, i = 0): Part {
  const p = parts(kind)[i];
  if (!p) {
    throw new Error(`the cup has no mesh ${i} of this kind`);
  }
  return p;
}

/** The desk top's height in the world. */
const TOP = -DESK;

describe('the cup of matcha on its coaster', () => {
  it('the coaster lies on the desk and the cup stands on its top', () => {
    const cup = part(LatheGeometry),
      disc = part(LatheGeometry, 1);
    expect(disc.box.min.y).toBeCloseTo(TOP, 3);
    expect(disc.box.max.y).toBeCloseTo(TOP + COASTER_T * MM, 3);
    expect(cup.box.min.y).toBeCloseTo(disc.box.max.y, 3);
  });

  it('the coaster is a thick disc, wider than the cup all round', () => {
    const cup = part(LatheGeometry),
      disc = part(LatheGeometry, 1);
    expect(disc.size.x).toBeCloseTo(disc.size.z, 3);
    expect(disc.size.y).toBeGreaterThanOrEqual(5 * MM);
    expect((disc.size.x - Math.max(cup.size.x, cup.size.z)) / 2).toBeGreaterThan(6 * MM);
    expect(disc.box.getCenter(new Vector3()).x).toBeCloseTo(cup.box.getCenter(new Vector3()).x, 0);
  });

  it('the matcha lies a little under the rim, inside the wall', () => {
    const cup = part(LatheGeometry),
      tea = part(CylinderGeometry),
      under = (cup.box.max.y - tea.box.max.y) / MM;
    expect(under).toBeGreaterThan(3);
    expect(under).toBeLessThan(8);
    expect(tea.size.x).toBeLessThan(cup.size.x);
    expect(tea.size.z).toBeLessThan(cup.size.z);
  });

  it('the shadow lies on the desk under the coaster, wider than it, and writes no depth', () => {
    const disc = part(LatheGeometry, 1),
      shade = part(PlaneGeometry),
      lift = (shade.box.min.y - TOP) / MM;
    expect(lift).toBeGreaterThan(0);
    expect(lift).toBeLessThan(COASTER_T / 2);
    expect(shade.size.y).toBeCloseTo(0, 3);
    expect(shade.size.x).toBeGreaterThan(disc.size.x + 10 * MM);
    expect(shade.mesh.castShadow).toBe(false);
    expect(shade.mesh.material).toBeInstanceOf(MeshBasicMaterial);
    expect(shade.mesh.material).toMatchObject({ transparent: true, depthWrite: false });
  });

  it('the steam rises from the matcha', () => {
    const tea = part(CylinderGeometry),
      middle = tea.box.getCenter(new Vector3()),
      { top } = teaCup(SPOT[0], DESK, SPOT[1]);
    expect(top[0]).toBeCloseTo(middle.x, 3);
    expect(top[1]).toBeCloseTo(middle.y, 0);
    expect(top[2]).toBeCloseTo(middle.z, 3);
  });
});
