// The racks' models, a chunk of its own (`racks.ts` loads it when the game first has a rack).
import type { Gear } from '../rack/gearlist';
import { RACKS } from '../rack/plan';
import { Rack } from '../rack/rack';

// (the leads' ways in the room, `rackleads.ts`: they need the plugs' models)
export { roomWays } from '../rack/gear/roomways';

export const makeRack = (id: keyof typeof RACKS, gear: readonly Gear[]): Rack => new Rack(RACKS[id], gear);
