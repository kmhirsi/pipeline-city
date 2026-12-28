/* oxlint-disable import/max-dependencies -- a rack joins its model, its place and what the world keeps of it */
// A rack that stands in the room (docs/render/rack.md "In the room"): which one, its model, and its place by the table of the places (`spots.ts`). All that the
// world does with racks goes over the list of them (`Racks.stands`), so one more rack is one more row.
import type * as threeTypes from 'three';
import type * as standTypes from '@/core/render/three/stand';
import { outOf } from '@/core/render/three/stand';
import type * as roomTypes from '@/features/room/render/three/room3d';
import { rackSpot } from '@/features/room/render/three/spots';
import type { PlaceId } from '@/worker/game/site/places';
import type * as siteracksTypes from '@/worker/game/site/racks';
import type { GearPlan } from '../rack/gear/layout';
import type { Gear } from '../rack/gearlist';
import type { RackNow } from '../rack/lens/words';
import type { Rack } from '../rack/rack';
import type { Roll } from './rackroll';

export type RackId = siteracksTypes.RackId;

/** A rack of the list that is asked for: what it is, where it goes, its devices. */
export interface RackRow {
  id: RackId;
  kind: siteracksTypes.RackKind;
  place: PlaceId;
  gear: readonly Gear[];
}

/** Where a rack's leads go to in the room (`rackleads.ts`): what they were made for, their ways from its place, how far it was out when they were last laid, the plug that is the room's own. */
export interface Leads {
  key: string;
  ways: GearPlan['ways'] | null;
  rolled: number;
  plug: threeTypes.Object3D | null;
}

/** A rack in the room. */
export interface Standing extends RackRow {
  readonly rack: Rack;
  /** The middle of its back on the floor and its turn, while it is not rolled out. */
  at: standTypes.Stand;
  /** A half rack's way out, for work at its rear. */
  roll: Roll;
  leads: Leads;
  /** What the overlay that is on says of it; null: none is on. */
  now: RackNow | null;
}

export const newLeads = (): Leads => ({ key: '', ways: null, rolled: 0, plug: null });
export const newStanding = (row: RackRow, rack: Rack): Standing => ({
  ...row,
  rack,
  at: { x: 0, y: 0, z: 0, turn: 0 },
  roll: { u: 0, to: 0, rear: false },
  leads: newLeads(),
  now: null,
});

/** The racks that stand, from the first that was bought. */
export type Stands = ReadonlyMap<RackId, Standing>;
export const standsOf = ({ stands }: { stands: Stands }): Standing[] => [...stands.values()];
/** The full racks among them. */
export const fullsOf = (racks: { stands: Stands }): Standing[] => standsOf(racks).filter((s) => s.kind === 'full');

/** Puts a rack at `own` of its place's frame: `z` out of it, `y` over the floor, tilted back by `tilt`. */
export function putAt({ rack: { root }, at }: Standing, own: { z: number; y: number; tilt: number }): void {
  root.position.set(...outOf(at, [0, own.y, own.z]));
  // (the tilt is about its own axis across)
  root.rotation.set(-own.tilt, at.turn, 0, 'YXZ');
  root.updateMatrixWorld(true);
}

/** Its place in this room. */
export function placeIn(room: Pick<roomTypes.Room3D, 'geo'>, s: Standing): void {
  s.at = rackSpot(s.place, room.geo.desk);
}

/** Its servers, from the foot up. */
export const serversIn = ({ gear }: Pick<RackRow, 'gear'>): Gear[] =>
  gear.filter((g) => g.kind === 'server').toSorted((a, b) => a.unit - b.unit);
