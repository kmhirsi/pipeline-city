/* oxlint-disable import/max-dependencies -- the machines and the racks beside the one in focus, out of their modules */
// The PCs that stand beside the one in focus, a frame at a time (pcs.ts): each lives on by its last snapshot (its fans turn while it runs) and draws in
// the detail that the eye needs there. And the place of the PC in focus, which the live layers hang in.
import { Box3, Raycaster, Vector2, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { caseOf } from '@/app/pcId';
import { seenFrom } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { boxOut, nearFrom, putAt } from '@/core/render/three/standview';
import { CASE } from '../../layout/layout';
import { drawsItself, farStep } from './far';
import type { Held } from './held';
import { machineHeight } from './machineview';
import { huskStep } from './husks';
import { isFull, spotOf } from './pcs';
import { atTiers } from './tiers';
import type * as pcsTypes from './pcs';
import { rgbStep } from './pclamps';
import { rackHeightSeen } from './rackids';
import type { Box, OrbitView } from './types';
import type { Core } from './world';

type Stand = standTypes.Stand;

/** The live layers' place and their camera follow the PC in focus. Call it after each move of the camera. */
export function placeStep({ stage, held }: Core): void {
  const spot = spotOf(held);
  putAt(stage.place, spot);
  nearFrom(stage.near, stage.camera, spot);
}

/** The machines' level of detail, one frame of `dt` seconds on. */
export function besideLod(c: Core, { dpr, dt }: { dpr: number; dt: number }): void {
  const { held, stage } = c;
  farStep(c, dt);
  huskStep(c);
  for (const { at, m } of held.others.filter((pc) => isFull(pc)).filter((pc) => drawsItself(held, pc.m))) {
    atTiers(at, () => {
      m.lod(stage.camera, stage.H, dpr);
    });
  }
  held.machine?.lod(stage.camera, stage.H, dpr);
}

/** The sim's short account of each machine says if it runs: the still PC's snapshot follows that. */
function told(pc: pcsTypes.StillPc): pcsTypes.StillPc['s'] {
  const now = machinesView.peek().machines.find((m) => m.id === pc.id);
  if (now && (now.powered !== pc.s.powered || now.phase !== pc.s.phase)) {
    pc.s = { ...pc.s, powered: now.powered, phase: now.phase };
    pc.stale = true;
  }
  return pc.s;
}

/** One frame of `dt` seconds of the PCs beside, and of the pair of RGB lights between the cases. */
export function besideFrame(held: Held, dt: number): void {
  rgbStep(held, dt);
  for (const pc of held.others) {
    // (its side panel and its lamps stand by the layout of its own case)
    atTiers(pc.at, () => {
      pc.m.frame(told(pc), { dt });
    });
  }
}

/** The least that `f` gives for the PCs that stand, by the place and the case (in the layout) of each. */
export function nearest(held: Held, f: (spot: Readonly<Stand>, box: Box) => number): number {
  let least = f(spotOf(held), CASE);
  for (const { m } of held.others) {
    const { min, max } = m.caseBox;
    least = Math.min(least, f(m.spot.at, { x: min.x, y: -max.y, w: max.x - min.x, h: max.y - min.y }));
  }
  return least;
}

/** The height a view shows at the PC or the server rack it is nearest to (`machineHeight`). */
export const seenHeight = (held: Held, v: OrbitView): number =>
  Math.min(
    nearest(held, (spot, box) => machineHeight(seenFrom(v, spot), box)),
    rackHeightSeen(held, v),
  );

const RAY = new Raycaster(),
  AT = new Vector2(),
  BOX = new Box3();

/** The case of a PC beside that a ray meets: where, and the id that a hover and a click find on it. */
export interface BesideHit {
  p: Vector3;
  id: string;
}

/** Where the pointer's ray first meets the case of a PC beside, when `before`, the nearest surface of the rest, does not hide it. Null: it does not. */
export function besideHit(
  held: Held,
  camera: threeTypes.Camera,
  { nx, ny, before }: { nx: number; ny: number; before: Vector3 | null },
): BesideHit | null {
  RAY.setFromCamera(AT.set(nx, ny), camera);
  const eye = RAY.ray.origin;
  let far = before?.distanceTo(eye) ?? Infinity,
    hit: BesideHit | null = null;
  for (const { id, m } of held.others) {
    const p = RAY.ray.intersectBox(boxOut(m.spot.at, BOX.copy(m.caseBox)), new Vector3());
    if (p && p.distanceTo(eye) < far) {
      far = p.distanceTo(eye);
      hit = { p, id: caseOf(id) };
    }
  }
  return hit;
}
