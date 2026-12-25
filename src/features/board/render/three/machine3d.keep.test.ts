// The cables a patch does not touch stay as they were built (`machine/keep.ts`), and all of them hang as in a machine built new.
import { describe, expect, it } from 'vitest';
import { Vector3 } from 'three';
import type * as threeTypes from 'three';
import { Game } from '@/worker/game/game';
import { BakeQueue } from '@/core/render/three/artlod';
import { roomGeo } from '@/features/room/render/shell/room';
import { Machine3D } from './machine3d';
import { quietCanvas } from './testutil';

quietCanvas();

const stage = (g: Game): Machine3D =>
  new Machine3D(g.snapshot(), roomGeo(), { q: new BakeQueue(), chips: null, inRoom: false, lod: false });

const isMesh = (o: threeTypes.Object3D): o is threeTypes.Mesh => 'isMesh' in o && o.isMesh === true;

/** Returns `value`, or fails the test when it is missing. */
function must<T>(value: T): NonNullable<T> {
  if (value === undefined || value === null) {
    throw new Error('expected a value, got nothing');
  }
  return value;
}

/** Takes a device out of the machine: its id among the player's parts. */
function takeOut(g: Game, id: string): string {
  const r = g.uninstall(id);
  if (!r.ok) {
    throw new Error(`${id} stays in: ${JSON.stringify(r)}`);
  }
  return must(r.invId);
}

/** The rigs of the cables as they stand, by id. */
const rigsOf = (m: Machine3D): Map<string, threeTypes.Object3D | undefined> =>
  new Map([...m.built].map(([id, b]) => [id, b.g.children.find((c) => c.userData['rig'] === true)]));

/** The vertices of all under `root` (the cables), and where they stand: the middle of each mesh, summed. */
function wiresOf(m: Machine3D, root: threeTypes.Object3D = m.wires): { verts: number; at: Vector3 } {
  m.root.updateMatrixWorld(true);
  let verts = 0;
  const at = new Vector3(),
    p = new Vector3();
  root.traverseVisible((o) => {
    if (!isMesh(o)) {
      return;
    }
    const pos = o.geometry.getAttribute('position');
    verts += pos.count;
    for (let i = 0; i < pos.count; i++) {
      at.add(p.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(o.matrixWorld));
    }
  });
  return { verts, at: at.divideScalar(Math.max(1, verts)) };
}

/** The cables of `m` are those of `want`: as many vertices, about the same middle (the mean of a sum, a tenth of a unit). */
function sameWires(m: Machine3D, want: ReturnType<typeof wiresOf>): void {
  const got = wiresOf(m);
  expect(got.verts).toBe(want.verts);
  expect(got.at.distanceTo(want.at)).toBeLessThan(0.1);
}

describe('the cables over a patch', () => {
  it.each(['fan', 'psu', 'nic'])(
    'hangs them as a new build with a %s out, then in, and keeps the ones it does not touch',
    (kind) => {
      const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }),
        m = stage(g),
        before = rigsOf(m);
      const { id, slot } = must(g.snapshot().devices.find((x) => x.kind === kind)),
        inv = takeOut(g, id);
      expect(m.patch(g.snapshot(), roomGeo())).toBe(true);
      sameWires(m, wiresOf(stage(g)));
      expect([...rigsOf(m)].some(([k, rig]) => before.get(k) === rig)).toBe(true);
      expect(g.install(inv, slot).ok).toBe(true);
      expect(m.patch(g.snapshot(), roomGeo())).toBe(true);
      sameWires(m, wiresOf(stage(g)));
    },
  );
});

describe('a patch made ahead', () => {
  // (a part that goes leaves cables that were built before, or none; the fans of a radiator hang new cords on the case)
  it.each([
    ['fan', false],
    ['psu', false],
    ['nic', false],
    ['ram', false],
    ['cpu', false],
    ['radiator', true],
  ])(
    'leaves the machine as it stands while it is made, and gives the same patch with a %s out, then in',
    (kind, cords) => {
      const g = new Game({ seed: 1, sandbox: true, preassembled: true, maxed: true }),
        m = stage(g),
        plain = stage(g); // (patched with nothing made ahead)
      const { id, slot } = must(g.snapshot().devices.find((x) => x.kind === kind)),
        inv = takeOut(g, id);
      const follow = (made: boolean): void => {
        const s = g.snapshot(),
          stood = wiresOf(m, m.root),
          rigs = rigsOf(m),
          run = must(m.prepare(s, roomGeo()));
        while (run.next().done !== true) {
          /* every slice in a row */
        }
        expect(wiresOf(m, m.root)).toStrictEqual(stood);
        expect([...rigsOf(m)]).toStrictEqual([...rigs]);
        expect(m.prepared.length > 0).toBe(made);
        expect(m.patch(s, roomGeo())).toBe(true);
        expect(m.prepared).toHaveLength(0);
        expect(plain.patch(s, roomGeo())).toBe(true);
        const want = wiresOf(plain, plain.root),
          got = wiresOf(m, m.root);
        expect(got.verts).toBe(want.verts);
        expect(got.at.distanceTo(want.at)).toBeLessThan(0.1);
      };
      follow(cords);
      expect(g.install(inv, slot).ok).toBe(true);
      follow(true);
    },
  );
});
