// How far the eye is from the racks and the air conditioner, for their hum (`app/audio/ears.ts`).
import type * as threeTypes from 'three';
import { Vector3 } from 'three';
import { earsAt } from '@/app/audio/ears';
import { COOLER, RACK_PLACE } from '@/features/room/render/three/backwall/plan';
import { standsOf } from './rackstand';
import type * as rackstandTypes from './rackstand';

/** A rack is 38,690 units high, and 2.05 m. */
const PER_M = 18_900;
/** What the ears take for a step (m): a smaller one changes no level that is heard. */
const STEP = 0.25;
/** The middle of a rack's height over its foot (units). */
const MID = { half: 9000, full: 19_000 } as const;

const AT = new Vector3(),
  COLD = new Vector3(COOLER.x, -COOLER.y, RACK_PLACE.z);
const metres = (from: threeTypes.Vector3, to: threeTypes.Vector3): number =>
  Math.round(from.distanceTo(to) / PER_M / STEP) * STEP;

/** The eye is at `eye` and these stand in the room. */
export function listen(
  eye: threeTypes.Vector3,
  racks: { stands: rackstandTypes.Stands; lists: { cooler?: boolean } },
): void {
  earsAt({
    racks: Object.fromEntries(
      standsOf(racks).map(({ id, kind, rack: { root } }) => [
        id,
        metres(eye, AT.copy(root.position).setY(root.position.y + MID[kind])),
      ]),
    ),
    cooler: racks.lists.cooler === true ? metres(eye, COLD) : null,
  });
}
