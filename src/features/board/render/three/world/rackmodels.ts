// The racks' models, a chunk of its own (`racks.ts` loads it when the game first has a rack).
import type { Gear } from '../rack/gearlist';
import { RACKS } from '../rack/plan';
import { Rack } from '../rack/rack';
import type { ServerFit } from '../rack/serverfit';

export { RackHands } from './rackhands';
export { RackLife } from './racklife';
// (the leads' ways in the room, `rackleads.ts`: they need the plugs' models)
export { bayWays, roomWays } from '../rack/gear/roomways';
export { switchState } from '../rack/gear/state';
export { UPLINK, WIRED, portsOf } from '../rack/gearstate';
export { ROLL_S, farther, rollAt } from '../rack/roll';
export { offState, runningState } from '../rack/state';

export const makeRack = (kind: keyof typeof RACKS, gear: readonly Gear[], fit: ServerFit): Rack =>
  new Rack(
    RACKS[kind],
    gear,
    Array.from({ length: RACKS[kind].units / 2 }, () => fit),
  );
