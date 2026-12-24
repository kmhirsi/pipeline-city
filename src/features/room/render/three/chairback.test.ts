// The desk chair's back (chairback.ts): its outline and its profile, what it costs to draw, that its cloth can take the light, and that it
// stays clear of the seat and the armrests.
import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { BACK, backPad, rearAt, spot } from './chairback';
import { MM } from './chairkit';

/** What the back must clear (chair3d.ts and chairseat.ts, mm): the seat pad's top, and an armrest pad's top and rear end. */
const SEAT_TOP = 545,
  ARM = { top: 676, rear: 125 };
/** The yoke plate's run up the back's rear face (chairyoke.ts), mm above the back's lower edge. */
const PLATE = [12, 258] as const;
/** The points round the outline, as the cushion has them. */
const AROUND = 96;

const isMesh = (o: threeTypes.Object3D): o is Mesh => o instanceof Mesh;
/** A mesh's count of triangles. */
const triangles = (m: Mesh): number => (m.geometry.getIndex()?.count ?? 0) / 3;
/** The points of a mesh, in millimetres. */
function points(m: Mesh): Vector3[] {
  const p = m.geometry.getAttribute('position');
  return Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i).divideScalar(MM));
}
/** The mean of a mesh's normals along z: under 0 it faces the sitter, over 0 the room behind the chair. */
function facing(m: Mesh): number {
  const normal = m.geometry.getAttribute('normal'),
    n = new Vector3();
  let sum = 0;
  for (let i = 0; i < normal.count; i++) {
    sum += n.fromBufferAttribute(normal, i).z;
  }
  return sum / normal.count;
}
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
/** The outline's place `j` steps round (it closes on itself). */
const outlineAt = (j: number): readonly [number, number] => spot(1, ((j % AROUND) / AROUND) * Math.PI * 2);
/** The outline's widest half between two shares of its height. */
function widest(from: number, to: number): number {
  let most = 0;
  for (let j = 0; j < AROUND; j++) {
    const [x, h] = outlineAt(j),
      inside = h >= from * BACK.h && h <= to * BACK.h;
    most = Math.max(most, inside ? Math.abs(x) : 0);
  }
  return most;
}
/** The sharpest turn the outline takes at a point, in radians. */
function sharpest(): number {
  let most = 0;
  for (let j = 0; j < AROUND; j++) {
    const a = outlineAt(j),
      b = outlineAt(j + 1),
      c = outlineAt(j + 2),
      turn = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]),
      // (the turn, brought back between -pi and pi)
      wrapped = Math.atan2(Math.sin(turn), Math.cos(turn));
    most = Math.max(most, Math.abs(wrapped));
  }
  return most;
}
/** How far the rear face's middle line leaves a straight line over the plate's run, at its worst (mm). */
function offStraight(): number {
  const [from, to] = PLATE,
    a = rearAt(0, from),
    b = rearAt(0, to);
  let most = 0;
  for (let h = from; h <= to; h += 6) {
    most = Math.max(most, Math.abs(a + ((b - a) * (h - from)) / (to - from) - rearAt(0, h)));
  }
  return most;
}
/** The rearmost depth of the points a test keeps. */
const rearmost = (list: Vector3[]): number => Math.max(...list.map((p) => p.z));

describe("the desk chair's back", () => {
  const pad = backPad(),
    meshes = pad.children.filter((o) => isMesh(o)),
    box = new Box3().setFromObject(pad, true),
    all = meshes.flatMap((m) => points(m));
  const top = all.filter((p) => p.y > BACK.y + BACK.h * 0.9),
    lumbar = all.filter((p) => p.y > BACK.y + 100 && p.y < BACK.y + 150 && Math.abs(p.x) < 60),
    beside = all.filter((p) => p.y < ARM.top + 15);

  it('is a front panel, a rear panel and a piped seam in one cloth, at most 6,500 triangles, each casting and taking shadows', () => {
    expect(meshes).toHaveLength(3);
    expect(new Set(meshes.map((m) => m.material)).size).toBe(1);
    let sum = 0;
    for (const m of meshes) {
      sum += triangles(m);
      expect([m.castShadow, m.receiveShadow]).toStrictEqual([true, true]);
    }
    expect(sum).toBeGreaterThan(3000);
    expect(sum).toBeLessThanOrEqual(6500);
  });

  it('has a unit normal and a place on the cloth at every point: a zero normal turns the frame black', () => {
    for (const m of meshes) {
      expect(m.geometry.getAttribute('uv').count).toBe(m.geometry.getAttribute('normal').count);
      expect(worstNormal(m)).toBeLessThan(1e-3);
    }
  });

  it('faces the sitter with its front and the room with its rear', () => {
    const ways = meshes.map((m) => facing(m));
    expect(ways[0]).toBeLessThan(-0.5);
    expect(ways[1]).toBeGreaterThan(0.5);
  });

  it('is a task chair back in size: about 0.47 m wide and tall, a cushion and not a board', () => {
    const mm = box.getSize(new Vector3()).divideScalar(MM);
    expect(mm.x).toBeGreaterThan(460);
    expect(mm.x).toBeLessThan(500);
    expect(mm.y).toBeGreaterThan(460);
    expect(mm.y).toBeLessThan(490);
    // (its depth takes in its lean and its wrap round the sitter)
    expect(mm.z).toBeGreaterThan(110);
    expect(mm.z).toBeLessThan(200);
  });

  it('has wide shoulders over a narrower foot, and a round outline with no corner the eye can count', () => {
    expect(widest(0.7, 1)).toBeGreaterThan(widest(0, 0.3) + 15);
    // (under 7 degrees a step: the silhouette reads as a curve against the window)
    expect(sharpest()).toBeLessThan(0.12);
  });

  it('leans back above the lumbar, and its rear stays straight where the yoke plate lies', () => {
    expect(rearmost(top)).toBeGreaterThan(rearmost(lumbar) + 30);
    // (under 4 mm off a straight line, or the plate waves with the lumbar)
    expect(offStraight()).toBeLessThan(4);
  });

  it('stands clear of the seat pad under it and of the armrest pads beside it', () => {
    expect(box.min.y / MM).toBeGreaterThan(SEAT_TOP + 30);
    expect(Math.min(...beside.map((p) => p.z))).toBeGreaterThan(ARM.rear + 20);
  });
});
