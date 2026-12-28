// Which things of the room have a tag now (`thingTags.ts` has their words), and where a click on a tag leads.
import { focusMachine, machinesView } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { openLaptop } from '@/features/business/ui/laptopState';
import type { MachineSummary } from '@/worker/protocol';
import { flyTo } from '../../render/board';
import { rackInView } from './statusView';
import { worstOf } from './tagWords';
import * as thingTags from './thingTags';

/** Shows the machine that needs the player most. */
export function goToWorst(ms: readonly MachineSummary[]): void {
  const to = worstOf(ms);
  if (to) {
    focusMachine(to.id);
  }
}

/** Goes to the server of the rack that needs the player most, or to the rack with none in it. The laptop opens. */
export function goToThing({ id, machines }: thingTags.Thing): void {
  if (machines.length > 0) {
    goToWorst(machines);
  } else if (id.startsWith('rack.')) {
    flyTo(id);
  } else {
    openLaptop();
  }
}

/** The things of the room with a tag. The laptop has one in the room view alone: near a machine it would only lie in the way. */
export function thingsNow(near: boolean): thingTags.Thing[] {
  const s = snapshot.value,
    racks = thingTags.rackThings(s?.site.racks ?? [], machinesView.value.machines, rackInView.value),
    laptop = near ? null : thingTags.laptopThing(s?.business);
  return laptop ? [...racks, laptop] : racks;
}
