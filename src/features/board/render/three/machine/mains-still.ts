// The part of a mains cord that never moves (`mains.ts`): from its device to where the player's end begins, held on its way.
import { Group } from 'three';
import { mat } from '@/core/render/three/materials';
import { seeThrough, unseen } from '@/core/render/three/pick';
import type { Solid } from '@/core/render/three/rope';
import { holders } from '../cableholds3d';
import { reversed } from '../power/runs';
import { cableMesh } from '../wires3d';
import type { Look, Mesh, V3 } from './types';

/**
 * A thin cord seen from afar is a pixel wide: an unseen sleeve three times as thick round it is what the pointer finds. A third of the run's
 * points are enough for it.
 */
function grabOf(run: V3[], cord: Look): Mesh {
  const grab = cableMesh(
    run.filter((_, i) => i % 3 === 0 || i === run.length - 1),
    { ...cord, r: cord.r * 3 },
  );
  grab.material = mat(0, { transparent: true, opacity: 0, depthWrite: false });
  return unseen(grab);
}

/** The still part: what hangs from its device (`run`), and what goes on from there held (`way`), by the holders of its own that stand on the wall (`holds`). */
interface Still {
  run: V3[];
  way: V3[];
  holds?: readonly Solid[];
}

/** The part of a cord that never moves: what hangs from its device (`run`), with the hand's grip on it, and what goes on from there held (`way`). Nothing grabs the monitor's (`still`). */
export function stillPart({ run, way, holds = [] }: Still, cord: Look, still: boolean): Group {
  const cable = cableMesh([...run, ...way], cord);
  return new Group().add(holders(holds), ...(still ? [seeThrough(cable)] : [cable, grabOf(run, cord)]));
}

/** The still part as the power goes: from the wall up to its device. */
export const upstream = ({ run, way }: Still): V3[] => [...reversed(way), ...reversed(run)];
