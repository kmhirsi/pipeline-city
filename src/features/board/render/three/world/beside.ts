/* oxlint-disable import/max-dependencies -- the machines and the racks beside the one in focus, out of their modules */
// The PC that stands beside the one in focus, a frame at a time (pcs.ts): it lives on by its last snapshot (its fans turn while it runs) and draws in
// the detail that the eye needs there. And the place of the PC in focus, which the live layers hang in.
import { Raycaster, Vector2, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { machinesView } from '@/app/machinesView';
import { caseOf } from '@/app/pcId';
import { seenFrom } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import { boxOut, nearFrom, putAt } from '@/core/render/three/standview';
import { CASE } from '../../layout/layout';
import type { Held } from './held';
import { machineHeight } from './machineview';
import { spotOf } from './pcs';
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

/** Both machines' level of detail. */
export function besideLod({ held, stage }: Core, dpr: number): void {
  const { other, machine } = held;
  if (other) {
    atTiers(other.at, () => {
      other.m.lod(stage.camera, stage.H, dpr);
    });
  }
  machine?.lod(stage.camera, stage.H, dpr);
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

/** One frame of `dt` seconds of the PC beside, and of the pair of RGB lights between the two. */
export function besideFrame(held: Held, dt: number): void {
  rgbStep(held, dt);
  const { other } = held;
  if (other) {
    // (its side panel and its lamps stand by the layout of its own case)
    atTiers(other.at, () => {
      other.m.frame(told(other), { dt });
    });
  }
}

/** The least that `f` gives for the PCs that stand, by the place and the case (in the layout) of each. */
export function nearest(held: Held, f: (spot: Readonly<Stand>, box: Box) => number): number {
  const { other } = held,
    here = f(spotOf(held), CASE);
  if (!other) {
    return here;
  }
  const { min, max } = other.m.caseBox;
  return Math.min(here, f(other.m.spot.at, { x: min.x, y: -max.y, w: max.x - min.x, h: max.y - min.y }));
}

/** The height a view shows at the PC or the server rack it is nearest to (`machineHeight`). */
export const seenHeight = (held: Held, v: OrbitView): number =>
  Math.min(
    nearest(held, (spot, box) => machineHeight(seenFrom(v, spot), box)),
    rackHeightSeen(held, v),
  );

/** The id that a hover and a click find on the case of the PC beside. */
export const besideId = ({ other }: Held): string => caseOf(other?.id ?? 0);

const RAY = new Raycaster(),
  AT = new Vector2();

/** Where the pointer's ray meets the case of the PC beside, when `before`, the nearest surface of the rest, does not hide it. Null: it does not. */
export function besideHit(
  held: Held,
  camera: threeTypes.Camera,
  { nx, ny, before }: { nx: number; ny: number; before: Vector3 | null },
): Vector3 | null {
  const { other } = held;
  if (!other) {
    return null;
  }
  RAY.setFromCamera(AT.set(nx, ny), camera);
  const box = boxOut(other.m.spot.at, other.m.caseBox.clone()),
    p = RAY.ray.intersectBox(box, new Vector3()),
    eye = RAY.ray.origin;
  return p && (!before || p.distanceTo(eye) < before.distanceTo(eye)) ? p : null;
}
