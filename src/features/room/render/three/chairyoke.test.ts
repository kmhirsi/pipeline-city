// The desk chair's yoke (chairyoke.ts): that it runs from the tilt box to the back, lies on the back's rear face, stays clear of the seat,
// and what it costs to draw.
import { describe, expect, it } from 'vitest';
import { Box3, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { BACK, rearAt } from './chairback';
import { MM } from './chairkit';
import { yoke } from './chairyoke';

/** What the yoke goes round (chair3d.ts and chairseat.ts, mm): the tilt box's rear face and top, and the seat pad's rear edge. */
const BOX = { rear: 140, top: 448 },
  SEAT_REAR = 230;
/** The bar's half width (mm): the knob's stem starts inside its side. */
const BAR_HALF = 42;

const isMesh = (o: threeTypes.Object3D): o is Mesh => o instanceof Mesh;
/** A mesh's count of triangles. */
const triangles = (m: Mesh): number => (m.geometry.getIndex()?.count ?? 0) / 3;
/** The points of a mesh in the chair's frame, in millimetres. */
function points(m: Mesh): Vector3[] {
  const p = m.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) =>
    new Vector3().fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).divideScalar(MM),
  );
}
/** The box round a mesh, in millimetres. */
const boxOf = (m: Mesh): Box3 => new Box3().setFromPoints(points(m));
/** How far a mesh's worst normal is from a unit length. */
function worstNormal(m: Mesh): number {
  const normal = m.geometry.getAttribute('normal'),
    n = new Vector3();
  let worst = 0;
  for (let i = 0; i < normal.count; i++) {
    worst = Math.max(worst, Math.abs(n.fromBufferAttribute(normal, i).length() - 1));
  }
  return worst;
}
/** How far behind the back's rear face a point is (mm): under 0 it is inside the cushion. */
const behind = (p: Vector3): number => p.z - rearAt(p.x, p.y - BACK.y);

describe("the desk chair's yoke", () => {
  const black = new MeshStandardMaterial(),
    steel = new MeshStandardMaterial(),
    g = new Group().add(...yoke({ black, steel }));
  g.updateMatrixWorld(true);
  const meshes = g.children.filter((o) => isMesh(o)),
    // (the moulding is the first part, the knob's stem and its grip the last two)
    bar = meshes.slice(0, 1).flatMap((m) => points(m)),
    [stem, grip] = meshes.slice(-2).map((m) => boxOf(m)),
    knob = { stem: stem ?? new Box3(), grip: grip ?? new Box3() },
    all = meshes.flatMap((m) => points(m)),
    high = all.filter((p) => p.y > BOX.top),
    plate = bar.filter((p) => p.y > 650 && p.y < 835).map((p) => behind(p)),
    bolts = meshes
      .filter((m) => m.material === steel && m.rotation.x !== 0)
      .map((m) => behind(m.position.clone().divideScalar(MM)));

  it('is a moulding, a hinge barrel with two steel caps, four bolts and a knob: ten meshes, at most 1,600 triangles', () => {
    expect(meshes).toHaveLength(10);
    expect(meshes.filter((m) => m.material === black)).toHaveLength(3);
    expect(meshes.filter((m) => m.material === steel)).toHaveLength(7);
    let sum = 0;
    for (const m of meshes) {
      sum += triangles(m);
      expect([m.castShadow, m.receiveShadow]).toStrictEqual([true, true]);
    }
    expect(sum).toBeGreaterThan(900);
    expect(sum).toBeLessThanOrEqual(1600);
  });

  it('has a unit normal at every point: a zero normal turns the frame black', () => {
    for (const m of meshes) {
      expect(worstNormal(m)).toBeLessThan(1e-3);
    }
  });

  it('runs from inside the tilt box, behind the seat, up to the middle of the back', () => {
    const box = new Box3().setFromPoints(bar);
    expect(box.min.z).toBeLessThan(BOX.rear - 40);
    expect(box.min.y).toBeGreaterThan(400);
    expect(box.max.y).toBeGreaterThan(BACK.y + BACK.h * 0.5);
    expect(box.max.y).toBeLessThan(BACK.y + BACK.h * 0.6);
    // (nothing of it above the tilt box comes nearer the seat pad's rear edge than 10 mm)
    expect(Math.min(...high.map((p) => p.z))).toBeGreaterThan(SEAT_REAR + 10);
  });

  it('lies on the back: its plate sunk a little into the rear face, nowhere off it and nowhere through it', () => {
    expect(plate.length).toBeGreaterThan(50);
    expect(Math.min(...plate)).toBeLessThan(-0.5);
    expect(Math.min(...plate)).toBeGreaterThan(-5);
    expect(Math.max(...plate)).toBeLessThan(18);
  });

  it('has its bolts on the plate and its knob on the bar', () => {
    expect(bolts).toHaveLength(4);
    // (the plate's face is 11 to 15 mm behind the back's; a head's middle is on it)
    expect(Math.min(...bolts)).toBeGreaterThan(8);
    expect(Math.max(...bolts)).toBeLessThan(16);
    expect(knob.stem.min.x).toBeLessThan(BAR_HALF);
    expect(knob.stem.max.x).toBeGreaterThan(knob.grip.min.x);
    expect(knob.grip.min.x).toBeGreaterThan(BAR_HALF);
  });
});
