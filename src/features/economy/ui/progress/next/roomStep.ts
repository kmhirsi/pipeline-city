// The next step of a player on the way to the last goal, the full room (features/site/SITE.md "The room is full"): what brings more watts, and cooler air when the
// room is hot. Pure: no DOM, no signals.

import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { HOT_ROOM_C } from '@/features/site/sim/climate';
import { airToBuy } from '@/features/site/ui/airModel';
import { fmtWatts } from '../leveluiGoal';
import type * as steps from './nextStep';

type Step = steps.NextStep;

const WALL = 'circuit20';
const SERVER = 'server2';

/** A hot room slows every part, and each machine takes more power for the same work. */
function cool(s: Snapshot): Step | null {
  const { airC, airCon } = s.site.climate,
    part = airToBuy(s),
    why = `it is ${Math.round(airC)} °C: every part runs hotter`;
  if (airC < HOT_ROOM_C) {
    return null;
  }
  if (part !== null) {
    return { id: 'room:cool', need: 'Get an air conditioner', why, go: { to: 'shop', part } };
  }
  return airCon?.on === false
    ? { id: 'room:cool', need: 'Switch the air conditioner on', why, go: { to: 'room' } }
    : null;
}

/** The first of these that the shop can sell now: with a place for it, and at this level. */
const forSale = ({ purchases }: Snapshot, ids: readonly string[]): Snapshot['purchases'][number] | undefined =>
  ids.flatMap(
    (id) => purchases.find((p) => p.id === id && p.locked === undefined && (p.blocked ?? '') === '') ?? [],
  )[0];

/** What makes the room take more: the machines that are off, then a circuit, a server or a rack to buy, then cards. */
function moreWatts(s: Snapshot, machines: readonly MachineSummary[], why: string): Step {
  const short = s.site.power.short?.[SERVER],
    off = machines.filter((m) => !m.powered),
    [first] = off,
    offer = forSale(s, [WALL, SERVER, 'rack2']);
  if (short && offer?.id !== WALL) {
    const full = `the ${short.circuit.toLowerCase()} has no power left`;
    return { id: 'room:share', need: 'Move some load to the other circuit', why: full, go: { to: 'room' } };
  }
  if (first && offer?.id !== WALL) {
    const cause = { goal: { to: 'room', at: 'case' }, machine: first.id } as const,
      need = off.length === 1 ? `Start ${first.name}` : `Start the ${off.length} machines that are off`;
    return { id: 'room:start', need, why, go: { to: 'cause', cause } };
  }
  if (offer) {
    const name = offer.id === WALL ? 'the wall circuit' : `one more ${offer.id === SERVER ? 'server' : 'rack'}`;
    return {
      id: `room:${offer.id}`,
      need: `${offer.affordable ? 'Get' : 'Save for'} ${name}`,
      why,
      go: { to: 'shop', part: offer.id },
    };
  }
  const cause = { goal: { to: 'shop', kind: 'gpu' }, machine: null } as const;
  return { id: 'room:cards', need: 'Fit more graphics cards', why, go: { to: 'cause', cause } };
}

/** At the top level: what the last goal needs now, or null (it is far, it is reached, or a steady profit is all that is missing). */
export function roomStep(s: Snapshot, machines: readonly MachineSummary[]): Step | null {
  const { full } = s.site.power;
  if (s.level.next !== null || !full) {
    return null;
  }
  const more = full.at === null && full.meanW < full.goalW;
  return (
    cool(s) ??
    (more ? moreWatts(s, machines, `the room takes ${fmtWatts(full.meanW)} of ${fmtWatts(full.goalW)}`) : null)
  );
}

/** The room is the limit once it is full: a faster processor is no step any more. */
export const isRoomFull = (s: Snapshot): boolean => (s.site.power.full?.at ?? null) !== null;
