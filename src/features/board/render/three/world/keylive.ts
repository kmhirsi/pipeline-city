// The client keys in a frame: how much of the heap's detail the eye can see, the key in the port as it works (`usbkey/live.ts`), and that key out of sight
// while the room still carries it there.
import { Vector3 } from 'three';
import { networkLens } from '@/app/hover';
import { screenPx } from '@/core/render/three/artlod';
import { heapDetail } from '@/features/room/render/three/room3d/heap';
import { HEAP } from '@/features/room/render/three/room3d/heapslots';
import { keyInAir } from '@/features/room/render/three/room3d/keys';
import { showKey } from '../machine/rigs';
import type { Snapshot } from './types';
import type { World } from './world';

const at = new Vector3();

/** The pixels a unit takes at `p` (world). */
const pxAt = ({ stage: { camera, H } }: World, p: Vector3): number =>
  screenPx(camera.position.distanceTo(p), camera.fov, H);

export function keysStep(w: World, s: Snapshot | null): void {
  const { machine, room } = w.held;
  if (room?.heap) {
    at.set((HEAP.x0 + HEAP.x1) / 2, room.heap.top, (HEAP.z0 + HEAP.z1) / 2);
    heapDetail(room, pxAt(w, at));
  }
  if (!machine?.key) {
    return;
  }
  if (room) {
    showKey(machine, keyInAir(room));
  }
  machine.key.live.step({
    does: s?.keyActivity ?? 'none',
    powered: s?.powered === true,
    t: w.clock.air / 1000,
    px: pxAt(w, machine.key.g.getWorldPosition(at)),
    lens: networkLens.peek(),
  });
}
