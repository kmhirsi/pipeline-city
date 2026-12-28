// The shapes of the room (`Business.site`) in the snapshot. types.ts re-exports them.

import type { SnapClimate, SnapPower } from '../../features/site/sim/snapTypes';
import type { PlaceId } from './site/places';
import type { GearKind, RackId, RackKind } from './site/racks';

export interface SnapGear {
  id: number;
  kind: GearKind;
  /** The lowest unit it takes (1 is at the foot), and how many. */
  unit: number;
  units: number;
  /** A server: its machine, and how deep its chassis is, mm. */
  machine?: number;
  depth?: number;
  /** A switch: its uplink has two cables, and it runs in the 10 Gbit/s cages. */
  links?: 2;
  fast?: true;
}

interface SnapRack {
  id: RackId;
  kind: RackKind;
  /** Where it stands (`places.ts`); null: in Parts. */
  place: PlaceId | null;
  units: number;
  /** The deepest chassis it takes, mm. */
  depth: number;
  gear: SnapGear[];
  /** What the shop pays for it with its gear, without its servers, dollars. */
  worth?: number;
}

/** The state of the room that no machine owns. */
export interface SnapSite {
  /** The racks of the player, in the order they were bought. */
  racks: SnapRack[];
  /** The circuits, the battery supplies and the power strips. */
  power: SnapPower;
  climate: SnapClimate;
}
