// A half rack rolls out from its place (docs/render/rack.md "The half rack rolls out"), for work at its rear, and back in: from under the desk, or from the foot of a shelf.
import { contact } from '@/app/audio/contacts';
import { leadsOut } from './rackleads';
import { putAt, standsOf } from './rackstand';
import type * as rackstandTypes from './rackstand';
import type { Core } from './world';

/** How far a half rack is out of its place (0 to 1), and where it goes to; `rear`: the view stands at its rear (work there brings it out too: `rackhands.ts`). */
export interface Roll {
  u: number;
  to: number;
  rear: boolean;
}

/** Every rack where its place and its roll have it, its leads still in their sockets. */
export function rollPlace({ held, stage }: Pick<Core, 'held' | 'stage'>): void {
  const { racks } = held;
  for (const s of standsOf(racks)) {
    // (the rug's edge is before the desk only)
    putAt(s, racks.models?.rollAt(s.roll.u, s.place === 'under') ?? { z: 0, y: 0, tilt: 0 });
  }
  leadsOut({ held, stage });
}

/** The view goes to this rack, to its rear or not: a half rack rolls out for its rear, and the others go home. */
export function rollFor({ held }: Pick<Core, 'held'>, to: rackstandTypes.Standing, rear: boolean): void {
  for (const s of standsOf(held.racks)) {
    s.roll.rear = rear && s === to && s.kind === 'half';
    s.roll.to = Number(s.roll.rear);
  }
}

/** How far a rack still has to go, out of its place (units). */
export function rollLeft({ held }: Pick<Core, 'held'>, { roll }: Pick<rackstandTypes.Standing, 'roll'>): number {
  const { models } = held.racks;
  return models ? models.rollAt(roll.to).z - models.rollAt(roll.u).z : 0;
}

/** `dt` seconds of one rack's way. */
function step({ roll }: rackstandTypes.Standing, by: number): void {
  if (roll.u === 0 || roll.u === 1) {
    contact({ what: 'rack', at: 'roll' });
  }
  roll.u = roll.u < roll.to ? Math.min(roll.to, roll.u + by) : Math.max(roll.to, roll.u - by);
  if (roll.u === roll.to) {
    contact({ what: 'rack', at: 'stand' });
  }
}

/** `dt` seconds of the ways of the racks that roll. */
export function rollStep(c: Pick<Core, 'held' | 'stage'>, dt: number): void {
  const { racks } = c.held,
    { models } = racks,
    going = standsOf(racks).filter(({ roll }) => roll.u !== roll.to);
  if (going.length === 0 || !models) {
    return;
  }
  for (const s of going) {
    step(s, dt / models.ROLL_S);
  }
  rollPlace(c);
  c.stage.shadows.reset();
  c.stage.demand.ask();
}
