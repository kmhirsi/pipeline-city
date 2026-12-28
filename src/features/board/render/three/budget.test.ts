/* oxlint-disable import/max-dependencies -- the budget counts the machine, the far PC, the room and the city */
// High's draw and triangle budget: the maxed machine, the room and the city, counted headless as `highident.test.ts` builds them. A count
// may rise by at most 5 % over its row in `BUDGET`. A rise must be a decision: raise the row in the same commit, with the reason in the message.
import { describe, expect, it, vi } from 'vitest';
import { Material, PerspectiveCamera, PlaneGeometry } from 'three';
import type * as threeTypes from 'three';

import { Room3D } from '@/features/room/render/three/room3d';
import { OutsideView } from '@/features/room/render/three/outside/view';
import { drawn } from '@/features/room/render/three/outside/sweep';
import { shown } from '@/core/render/three/pick';
import { snap } from '@/core/ui/testdata';
import type { Snapshot } from '@/worker/protocol';
import { Atlas } from './far/atlas';
import { BODY_TRIS } from './far/made';
import { FarModel } from './far/model';
import { partSteps, readMachine } from './far/read';
import { runFarJob } from './far/shape/farjob';
import { ROOM_ANGLE } from './world/consts';
import { glowPlane } from './world/stillglow';
import { buildMachine, maxedSnapshot, quietCanvas } from './testutil';

type Mesh = threeTypes.Mesh;
type Object3D = threeTypes.Object3D;

/** Returns `value` when it is present, otherwise `fallback`. */
function or<T>(value: T, fallback: NonNullable<T>): NonNullable<T> {
  if (value === undefined || value === null) {
    return fallback;
  }
  return value;
}

const isMesh = (o: unknown): o is Mesh => typeof o === 'object' && o !== null && 'isMesh' in o && o.isMesh === true;
function asMesh(o: unknown): Mesh {
  if (!isMesh(o)) {
    throw new Error('expected a Mesh');
  }
  return o;
}

quietCanvas();

/** The part of `node:process` this test uses: the place the counts go. */
interface NodeProcess {
  stdout: { write: (text: string) => boolean };
}

const { stdout } = await vi.importActual<NodeProcess>('node:process');

/** The budget: the High counts at the time of the last decision. Keep each row a number; a rise needs a reason in the commit. */
export const BUDGET = {
  /** Machine and room: the draw calls a camera on layer 0 makes. */
  machineRoomDraws: 761, // (was 808 before the lamp, the monitor's body and the router's lights merged at every tier)
  /** Machine and room: the vertices of the meshes drawn. */
  machineRoomVerts: 1_304_309, // (was 1,241,506 before the laptop on the desk)
  /** The second PC, maxed, on the bench in the room's view: its small parts as stand-ins. It comes on top of the machine and the room. */
  besidePcDraws: 156,
  besidePcVerts: 698_000,
  /** A far PC (`far/`), whatever its parts; and all the PCs that are not in focus together, each of other parts, in a full room. */
  farPcDraws: 3,
  farPcTris: 8000,
  restDraws: 80,
  restTris: 300_000,
  /** City: the triangles drawn (instances counted). */
  cityTris: 4_590_818, // (was 2,865,126 before the buildings drew their depth first, which halves the picture's GPU time)
} as const;

/** The slack over a row before the test fails. */
const SLACK = 1.05;

/** Draws and drawn vertices of the meshes under each root, counted as `highident.test.ts` counts a draw. */
function countMachineRoom(roots: Object3D[]): { draws: number; verts: number } {
  const total = { draws: 0, verts: 0 };
  for (const root of roots) {
    const got = countRoot(root);
    total.draws += got.draws;
    total.verts += got.verts;
  }
  return total;
}

/** Draws and drawn vertices of the meshes under one root. */
function countRoot(root: Object3D): { draws: number; verts: number } {
  let draws = 0,
    verts = 0;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!isMesh(o)) {
      return;
    }
    const mesh = asMesh(o);
    const drawnHere = shown(o) && (mesh.layers.mask & 1) !== 0 && [mesh.material].flat().some((x) => x.visible);
    if (!drawnHere) {
      return;
    }
    draws += 1;
    verts += or(mesh.geometry.attributes['position']?.count, 0);
  });
  return { draws, verts };
}

/** Triangles drawn under the scene, counted as `outside/highident.test.ts` counts them (an instanced mesh's copies included). */
function countCityTris(scene: Object3D): number {
  let tris = 0;
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!isMesh(o)) {
      return;
    }
    const mesh = o as Mesh & { isInstancedMesh?: boolean; count?: number };
    const indices = drawn(mesh.geometry);
    if (!mesh.visible || indices <= 0) {
      return;
    }
    tris += (indices / 3) * (mesh.isInstancedMesh === true ? or(mesh.count, 1) : 1);
  });
  return Math.round(tris);
}

/** The PCs that stand still in a room that is full of them (docs/ROOM_PLACES.md): 19 places, one PC in focus. */
const STILL = 18;

/** The draws and the triangles of the PC `s` as a far one. */
function farCount(s: Snapshot): { draws: number; tris: number } {
  const m = buildMachine(s, true, true),
    { sources, rotors, lo, hi } = readMachine(m, s),
    parts = finished(partSteps(sources)),
    shape = runFarJob({ parts, rotors, lo, hi, tris: BODY_TRIS, atlas: 1024 }),
    atlas = new Atlas(1, 1),
    model = new FarModel({
      shape,
      rotors,
      atlas,
      glass: { geometry: new PlaneGeometry(), material: new Material() },
      glow: glowPlane(),
      lo,
      hi,
    });
  return { draws: countRoot(model.root).draws, tris: model.tris };
}

/** Runs steps to their end. */
function finished<T>(run: Generator<unknown, T>): T {
  for (;;) {
    const x = run.next();
    if (x.done === true) {
      return x.value;
    }
  }
}

/** Each count must stay within its row plus the slack. */
const within = (got: number, row: number): boolean => got <= row * SLACK;

describe('High draw and triangle budget', () => {
  it('machine and room draws and vertices stay within BUDGET', () => {
    const machine = buildMachine(maxedSnapshot(), true, true);
    const room = new Room3D();
    const { draws, verts } = countMachineRoom([machine.root, room.root]);
    stdout.write(`High budget: machine+room ${draws} draws, ${verts} verts\n`);
    expect(within(draws, BUDGET.machineRoomDraws), `draws ${draws} > ${BUDGET.machineRoomDraws} + 5 %`).toBe(true);
    expect(within(verts, BUDGET.machineRoomVerts), `verts ${verts} > ${BUDGET.machineRoomVerts} + 5 %`).toBe(true);
  }, 600_000);

  it('a second PC on the bench stays within BUDGET', () => {
    const machine = buildMachine(maxedSnapshot(), true, true),
      eye = new PerspectiveCamera(ROOM_ANGLE.fov, 16 / 9, 100, 400_000);
    eye.position.set(0, 0, 95_000);
    eye.updateMatrixWorld(true);
    machine.root.position.set(-36_000, -6000, -1200);
    machine.root.updateMatrixWorld(true);
    machine.lod(eye, 1080, 1);
    const { draws, verts } = countMachineRoom([machine.root]);
    stdout.write(`High budget: second PC ${draws} draws, ${verts} verts\n`);
    expect(within(draws, BUDGET.besidePcDraws), `draws ${draws} > ${BUDGET.besidePcDraws} + 5 %`).toBe(true);
    expect(within(verts, BUDGET.besidePcVerts), `verts ${verts} > ${BUDGET.besidePcVerts} + 5 %`).toBe(true);
  }, 600_000);

  it('the PCs not in focus stay within BUDGET as far ones, maxed and small', () => {
    const kinds = [maxedSnapshot(), snap({ boardTier: 0, caseTier: 0 })].map((s) => farCount(s));
    for (const { draws, tris } of kinds) {
      stdout.write(`High budget: far PC ${draws} draws, ${tris} tris\n`);
      expect(draws).toBeLessThanOrEqual(BUDGET.farPcDraws);
      expect(tris).toBeLessThanOrEqual(BUDGET.farPcTris);
    }
    expect(Math.max(...kinds.map((k) => k.draws)) * STILL).toBeLessThanOrEqual(BUDGET.restDraws);
    expect(Math.max(...kinds.map((k) => k.tris)) * STILL).toBeLessThanOrEqual(BUDGET.restTris);
  }, 300_000);

  it('city triangles stay within BUDGET', () => {
    const view = new OutsideView([0, 0, 10, 10, 0]);
    const tris = countCityTris(view.scene);
    stdout.write(`High budget: city ${tris} tris\n`);
    expect(within(tris, BUDGET.cityTris), `tris ${tris} > ${BUDGET.cityTris} + 5 %`).toBe(true);
  }, 600_000);
});
