// High's draw and triangle budget: the maxed machine, the room and the city, counted headless as `highident.test.ts` builds them. A count
// may rise by at most 5 % over its row in `BUDGET`. A rise must be a decision: raise the row in the same commit, with the reason in the message.
import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera } from 'three';
import type * as threeTypes from 'three';

import { Room3D } from '@/features/room/render/three/room3d';
import { OutsideView } from '@/features/room/render/three/outside/view';
import { drawn } from '@/features/room/render/three/outside/sweep';
import { shown } from '@/core/render/three/pick';
import { ROOM_ANGLE } from './world/consts';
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
  machineRoomDraws: 772, // (was 808 before the lamp, the monitor's body and the router's lights merged at every tier)
  /** Machine and room: the vertices of the meshes drawn. */
  machineRoomVerts: 1_311_947, // (was 1,241,506 before the laptop on the desk)
  /** The second PC, maxed, on the bench in the room's view: its small parts as stand-ins. It comes on top of the machine and the room. */
  besidePcDraws: 156,
  besidePcVerts: 698_000,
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
  }, 120_000);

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
  }, 120_000);

  it('city triangles stay within BUDGET', () => {
    const view = new OutsideView([0, 0, 10, 10, 0]);
    const tris = countCityTris(view.scene);
    stdout.write(`High budget: city ${tris} tris\n`);
    expect(within(tris, BUDGET.cityTris), `tris ${tris} > ${BUDGET.cityTris} + 5 %`).toBe(true);
  }, 180_000);
});
