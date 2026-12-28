// The views of the server in view (docs/render/rack.md "The hands"): its front, its inside from over it once it is out, its processors, its cards, and its rear, for
// which the half rack rolls out.
import { Vector3 } from 'three';
import { hover } from '@/app/hover';
import { serverSight } from '@/app/interaction';
import type * as rackhandsTypes from './rackhands';
import { rollLeft } from './rackroll';
import { fitted } from './rackview';
import type * as racksTypes from './racks';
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
/** The yaw of a rack's front and of its rear: the full rack looks to the window, the half one to the bed. */
const YAW: Readonly<Record<racksTypes.RackId, readonly [front: number, rear: number]>> = {
  full: [Math.PI, 2 * Math.PI],
  half: [0, -Math.PI],
};

/** The last flight to a server, while the player leaves the view there. */
let at: { sight: Sight; goal: OrbitView } | null = null;

/** Flies to a view of the server in view. False: none is in view, or its rack does not stand yet. */
export function flyToSight(s: Scope, sight: Sight): boolean {
  const { hands, roll } = s.held.racks,
    where = serverInView()?.rack,
    box = where ? hands?.sight(sight) : null,
    rear = sight === 'rear';
  if (!where || !box || (where.id !== 'half' && where.id !== 'full')) {
    return false;
  }
  if (where.id === 'half') {
    roll.rear = rear;
    roll.to = Number(rear);
    box.translate(new Vector3(0, 0, rollLeft(s)));
  }
  const { yaw, ...look } = LOOKS[sight],
    [front, back] = YAW[where.id];
  flyBack(s, fitted(s, box, { look: { ...look, yaw: yaw === 0 ? front : back }, open: rear && where.id === 'full' }));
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
