// The pair of lights a case's RGB makes (`machine/caselamps.ts`): one pair for the room, in the PC in focus. A second pair would link every lit program
// again. A change of focus dims it in the old case, then it comes up in the new one; a case without it glows by its strips and rings alone.
import type { Machine3D } from '../machine3d';
import type { Held } from './held';
import { machinesOf } from './pcs';
import { glowStep } from './stillglow';

/** Seconds the pair takes to go down, and to come up. */
const DIM_S = 0.25;

/** The machine `m` has the pair from now on; any other gives its own up. */
export function lampsTo(held: Held, m: Machine3D): void {
  for (const x of [...machinesOf(held), held.lamps]) {
    if (x && x !== m) {
      x.root.remove(x.rgb, x.spill);
    }
  }
  m.root.add(m.rgb, m.spill);
  held.lamps = m;
}

/** One frame of `dt` seconds of the pair on its way to the PC in focus. */
export function lampStep(held: Held, dt: number): void {
  const { machine: m, lamps } = held;
  if (!m) {
    return;
  }
  if (lamps === m) {
    m.lampGain = Math.min(1, m.lampGain + dt / DIM_S);
    return;
  }
  if (lamps && lamps.lampGain > 0) {
    lamps.lampGain = Math.max(0, lamps.lampGain - dt / DIM_S);
    return;
  }
  m.lampGain = 0;
  lampsTo(held, m);
}

/** One frame of the cases' RGB light: the pair, and the glow in the case without it (`stillglow.ts`). */
export function rgbStep(held: Held, dt: number): void {
  lampStep(held, dt);
  glowStep(held);
}
