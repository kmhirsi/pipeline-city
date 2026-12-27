// The half rack rolls out from under the desk (docs/render/rack.md "The half rack rolls out"), for work at its rear, and back in.
import { contact } from '@/app/audio/contacts';
import { FLOOR_Y, RACK_SPOT } from '@/features/room/render/three/roomplan';
import { leadsOut } from './rackleads';
import type { Core } from './world';

/** How far the half rack is out from under the desk (0 to 1), and where it goes to; `rear`: the view stands at its rear (work there brings it out too: `rackhands.ts`). */
export interface Roll {
  u: number;
  to: number;
  rear: boolean;
}

/** The half rack where its roll has it, its leads still in their sockets. */
export function rollPlace({ held, stage }: Pick<Core, 'held' | 'stage'>): void {
  const { racks } = held,
    { half, models, roll } = racks;
  if (half && models) {
    const { z, y, tilt } = models.rollAt(roll.u);
    half.root.position.setY(y - FLOOR_Y).setZ(RACK_SPOT.z0 + z);
    half.root.rotation.x = -tilt;
    half.root.updateMatrixWorld(true);
  }
  leadsOut({ held, stage });
}

/** How far it still has to go (units along z). */
export function rollLeft({ held }: Pick<Core, 'held'>): number {
  const { roll, models } = held.racks;
  return models ? models.rollAt(roll.to).z - models.rollAt(roll.u).z : 0;
}

/** `dt` seconds of its way. */
export function rollStep(c: Pick<Core, 'held' | 'stage'>, dt: number): void {
  const { roll, models } = c.held.racks;
  if (roll.u === roll.to || !models) {
    return;
  }
  const step = dt / models.ROLL_S;
  if (roll.u === 0 || roll.u === 1) {
    contact({ what: 'rack', at: 'roll' });
  }
  roll.u = roll.u < roll.to ? Math.min(roll.to, roll.u + step) : Math.max(roll.to, roll.u - step);
  if (roll.u === roll.to) {
    contact({ what: 'rack', at: 'stand' });
  }
  rollPlace(c);
  c.stage.shadows.reset();
  c.stage.demand.ask();
}
