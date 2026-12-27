// Dev only: the server racks stood in the room, to judge them there (docs/render/rack.md). `?rack` in the page's address (`=full`, `=both`; else the half one), or
// `__board.rack({...})`.
import { Box3, Vector3 } from 'three';
import { FULL_GEAR, HALF_GEAR } from '../rack/gearlist';
import type * as gearTypes from '../rack/gearlist';
import { askRacks } from './racks';
import type * as racksTypes from './racks';
import type { World } from './world';

/** Which racks stand (`stand`), and on one of them (`rack`) which server is out (from the foot up), how far (0 to 1), its lid off. */
export interface RackPose {
  stand?: racksTypes.RackId | 'both';
  cooler?: boolean;
  half?: readonly gearTypes.Gear[];
  full?: readonly gearTypes.Gear[];
  rack?: racksTypes.RackId;
  server?: number;
  out?: number;
  lid?: boolean;
}

/** Stands the racks in the room, or poses them again (`null`: they go). Returns the size of the posed one in the room. */
export async function standRack(
  w: World,
  pose: RackPose | null = {},
): Promise<{ w: number; h: number; d: number } | null> {
  if (pose === null) {
    await askRacks(w, { half: null, full: null });
    return null;
  }
  const { stand = 'half', rack = stand === 'both' ? 'full' : stand, server = 1, out = 0, lid = false } = pose;
  await askRacks(w, {
    half: stand === 'full' ? null : (pose.half ?? HALF_GEAR),
    full: stand === 'half' ? null : (pose.full ?? FULL_GEAR),
    cooler: pose.cooler ?? stand !== 'half',
  });
  const posed = w.held.racks[rack];
  if (!posed) {
    return null;
  }
  posed.pull(server, out, lid);
  w.stage.shadows.reset();
  w.stage.demand.ask();
  const size = new Box3().setFromObject(posed.root).getSize(new Vector3());
  return { w: size.x, h: size.y, d: size.z };
}

/** The page's address asks for a rack (`?rack`): it stands once the room does. */
export function rackByAddress(w: World): void {
  const asked = new URLSearchParams(location.search).get('rack');
  if (asked === null) {
    return;
  }
  const wait = setInterval(() => {
    if (w.held.room && w.held.machine) {
      clearInterval(wait);
      void standRack(w, { stand: asked === 'full' || asked === 'both' ? asked : 'half' });
    }
  }, 500);
}
