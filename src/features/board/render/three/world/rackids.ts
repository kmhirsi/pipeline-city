// The ids of the server racks (docs/render/interact.md "The racks"): `rack` (the first full rack, else the first one), `rack.<rack>` (`rack.half`, `rack.full`,
// `rack.rack3`), and `rack.<rack>.u<unit>` for a device by its lowest unit.
import { Box3, Vector3 } from 'three';
import { eyeOf } from '@/core/render/three/camera';
import { axesOf } from '@/core/render/three/freelook';
import { tag } from '@/core/render/three/pick';
import { isRackId } from '@/worker/game/site/racks';
import type { Held } from './held';
import { fullsOf, standsOf } from './rackstand';
import type * as rackstandTypes from './rackstand';
import type { OrbitView } from './types';
import type { Core } from './world';

/** The ids the pointer, the outline and the flights find a rack and its devices by. */
export function nameRack({ id, rack }: Pick<rackstandTypes.Standing, 'id' | 'rack'>): void {
  tag(rack.root, `rack.${id}`);
  for (const [unit, device] of rack.devices) {
    tag(device, `rack.${id}.u${unit}`);
  }
}

/** What an id names: a rack that stands, or a device in it. */
export interface Asked {
  stand: rackstandTypes.Standing;
  /** The device's lowest unit; null: the whole rack. */
  unit: number | null;
}

const ID = /^rack(?:\.(?<which>[a-z]+\d*)(?:\.u(?<unit>\d+))?)?$/u;

/** The rack and the device an id names; null: no such id, or no such rack stands. */
export function rackAsked({ held: { racks } }: Pick<Core, 'held'>, id: string | null): Asked | null {
  const m = ID.exec(id ?? ''),
    { which, unit } = m?.groups ?? {};
  if (!m || (which !== undefined && !isRackId(which))) {
    return null;
  }
  const stand = which === undefined ? (fullsOf(racks)[0] ?? standsOf(racks)[0]) : racks.stands.get(which);
  return stand ? { stand, unit: unit === undefined ? null : Number(unit) } : null;
}

/** The machine that an id's device is; null: no server, or one of the dev views. */
export function serverAt(c: Core, id: string): number | null {
  const asked = rackAsked(c, id);
  return asked?.stand.gear.find((g) => g.unit === asked.unit)?.machine ?? null;
}

/** The room an id's rack takes, or its device's; null: the id names none that stands. */
export function rackBox(c: Core, id: string): Box3 | null {
  const asked = rackAsked(c, id),
    device = asked?.unit === null ? null : asked?.stand.rack.rootAt(asked.unit);
  if (!asked) {
    return null;
  }
  return device ? new Box3().setFromObject(device) : asked.stand.rack.bounds(new Box3());
}

/** Does the eye look away from the desk, to the wall where the full racks stand? */
export const facesRack = ({ held, stage }: Core): boolean =>
  fullsOf(held.racks).length > 0 && stage.camera.matrixWorld.elements[10] < -0.2;

const BOX = new Box3(),
  EYE = new Vector3(),
  TO = new Vector3();

/**
 * The height a view shows at the rack it is nearest to, as `machineHeight` has it for a PC: it grows as the eye turns away. The eye adapts by it, and the walk
 * goes slower by a rack.
 */
export function rackHeightSeen({ racks }: Held, v: OrbitView): number {
  const eye = eyeOf(v),
    { ahead } = axesOf(v);
  let least = Infinity;
  for (const { rack } of standsOf(racks)) {
    rack
      .bounds(BOX)
      .clampPoint(EYE.set(eye.x, eye.y, eye.z), TO)
      .sub(EYE);
    const away = Math.max(1, TO.length()),
      facing = Math.max(0.3, (ahead.x * TO.x + ahead.y * TO.y + ahead.z * TO.z) / away);
    least = Math.min(least, (away / facing ** 3) * 2 * Math.tan((v.fov * Math.PI) / 360));
  }
  return least;
}
