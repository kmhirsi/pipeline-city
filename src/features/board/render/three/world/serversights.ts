// The views of the server in view (docs/render/rack.md "The hands"): its front, its inside from over it once it is out, its processors, its cards, and its rear, for
// which a half rack rolls out.
import { hover } from '@/app/hover';
import { serverSight } from '@/app/interaction';
import type * as rackhandsTypes from './rackhands';
import { rollFor } from './rackroll';
import { seenIn, standInView } from './rackseen';
import { fitted, rolled, yawsOf } from './rackview';
import { flyBack } from './flights';
import { serverInView } from './serverview';
import type { OrbitView, Scope } from './types';

type Sight = rackhandsTypes.Sight;

/** The angles off the rack's front, the lens and the share of the free window. */
const LOOKS: Readonly<Record<Sight, { yaw: number; pitch: number; fov: number; margin: number }>> = {
  front: { yaw: 0, pitch: 0.07, fov: 26, margin: 0.86 },
  open: { yaw: 0, pitch: 1.02, fov: 30, margin: 0.84 },
  cpu: { yaw: 0, pitch: 1.12, fov: 26, margin: 0.86 },
  cards: { yaw: 0, pitch: 0.95, fov: 26, margin: 0.8 },
  rear: { yaw: 1, pitch: 0.12, fov: 34, margin: 0.8 },
};
/** The last flight to a server, while the player leaves the view there. */
let at: { sight: Sight; goal: OrbitView } | null = null;

/** Flies to a view of the server in view. False: none is in view, or its rack does not stand yet. */
export function flyToSight(s: Scope, sight: Sight): boolean {
  const { racks } = s.held,
    stand = standInView(racks),
    rear = sight === 'rear';
  if (racks.hands) {
    // (the focus can go from a server to one in another rack in this very frame: the hands go along first, or the view would be of the server before)
    const seen = seenIn(racks);
    racks.hands.focus(seen?.server ?? null, seen?.s ?? null);
  }
  const box = stand && racks.hands?.sight(sight);
  if (!stand || !box) {
    return false;
  }
  rollFor(s, stand, rear);
  const { yaw, ...look } = LOOKS[sight],
    [front, back] = yawsOf(stand);
  flyBack(
    s,
    fitted(s, rolled(s, stand, box), {
      look: { ...look, yaw: yaw === 0 ? front : back },
      open: rear && stand.kind === 'full',
      place: stand.place,
    }),
  );
  at = { sight, goal: s.cam.goal };
  hover.value = null; // (the pointer rests on nothing while the server goes by)
  s.stage.demand.ask();
  return true;
}

/** The view of the server that the camera is at, or on its way to; null: the player went on from there. */
export function sightNow({ cam }: Pick<Scope, 'cam'>): Sight | null {
  return at && serverInView() && (cam.goal === at.goal || cam.held?.to === at.goal) ? at.sight : null;
}

/** The page's own word for it follows (the View ladder, the marks of the alerts). */
export function tellSight(s: Pick<Scope, 'cam'>): void {
  serverSight.value = sightNow(s);
}
