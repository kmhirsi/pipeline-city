// The air of a machine as the airflow lens shows it (`view.ts`): the solved flow, the particles in it and their ribbons.
import type { Snapshot } from '@/worker/protocol';
import { effective } from '@/app/graphics';
import type { AirSim } from './build';
import { AirParticles } from './particles';
import { psuBay } from './plan';
import { Ribbons } from './ribbons';

/** The share of the air particles by the graphics setting (Off, Low, High): the lens always shows some. */
const DENSITY = [0.4, 0.7, 1];
/** Air particles at full density: few, each a fine streak, so the flow reads and the heat is what the eye finds. */
const COUNT = 260;
/** The air in the supply's unit shows this far past its box, too. */
const PAST = 150;

export interface Air {
  sim: AirSim;
  particles: AirParticles;
  ribbons: Ribbons;
}

/** The particles at the graphics setting. */
export const wanted = (): number => Math.round(COUNT * (DENSITY[effective.peek().particles] ?? 1));

export function airShown(sim: AirSim, snap: Snapshot): Air {
  const particles = new AirParticles(sim, wanted(), 7),
    ribbons = new Ribbons(particles),
    // the supply's unit hides what it holds: the air in it is drawn over the casing, a little past it
    bay = psuBay(snap);
  if (bay) {
    const [x0, y0, z0] = bay.min,
      [x1, y1, z1] = bay.max;
    ribbons.xray([x0 - PAST, y0 - PAST, z0 - PAST], [x1 + PAST, y1 + PAST, z1 + PAST]);
  }
  return { sim, particles, ribbons };
}
