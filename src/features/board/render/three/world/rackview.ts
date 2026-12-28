// The views of the server racks (docs/render/interact.md "The racks"): a whole rack from its front, the full one from its rear too, and one device by its
// front. The ids: `rack` (the full rack, else the half one), `rack.half`, `rack.full`, and `rack.<rack>.u<unit>` for a device by its lowest unit.
import { Box3, Vector3 } from 'three';
import { viewInset } from '@/app/hover';
import { eyeOf, panBy } from '@/core/render/three/camera';
import type * as cameraTypes from '@/core/render/three/camera';
import { axesOf } from '@/core/render/three/freelook';
import type * as freelookTypes from '@/core/render/three/freelook';
import { COOLER, RACK_PLACE, RACK_REACH } from '@/features/room/render/three/backwall/plan';
import { FRONT_Z, eyeRoom } from '@/features/room/render/three/roomplan';
import { flyBack } from './flights';
import { rackAsked } from './rackids';
import { rollLeft } from './rackroll';
import type * as rackidsTypes from './rackids';
import type { OrbitView, Scope } from './types';

/** How a rack is seen: the eye's angles, its lens, the share of the free window it fills. */
interface Look {
  yaw: number;
  pitch: number;
  fov: number;
  margin: number;
  /** The eye comes no nearer to the glass than this (z): the PC on the desk stays behind it. */
  from?: number;
}
/** The full rack's front from beside the desk, its rear from behind the wall, a little to the side of the strips; the half rack from the chair's side. */
const LOOKS = {
  full: { yaw: Math.PI + 0.22, pitch: 0.05, fov: 34, margin: 0.88, from: 9000 },
  rear: { yaw: 2 * Math.PI + 0.3, pitch: 0.04, fov: 34, margin: 0.88 },
  half: { yaw: -0.3, pitch: 0.16, fov: 30, margin: 0.74 },
  // (the eye kneels under the desk, between the wall and the rack that rolled out)
  halfRear: { yaw: -Math.PI - 0.12, pitch: 0.06, fov: 40, margin: 0.92 },
  // (the air conditioner, high on the wall)
  air: { yaw: Math.PI + 0.3, pitch: -0.12, fov: 34, margin: 0.72, from: 9000 },
} as const satisfies Record<string, Look>;
/** A device by its front, seen from a little over it. */
const DEVICE = { pitch: 0.07, fov: 26, margin: 0.86 } as const;
/** The widest lens a view opens to, when a wall stops the eye before the rack is in the picture. */
const WIDEST = 72;
/** How far behind the back wall the eye may stand: the view of the full rack's rear. */
const BEHIND = 90_000;

/** Is this point the full rack's, or one of a server out on its rails? */
const byRack = ({ x, z }: { x: number; z: number }): boolean =>
  Math.abs(x - RACK_PLACE.x) < 2 * RACK_PLACE.half && z > RACK_PLACE.z - RACK_PLACE.d - 1.2 * RACK_REACH;

/**
 * Where the hand may take the eye: the room; round the full rack (a turn that holds it, or an eye that is behind it already) the back wall gives way too, so the
 * walk goes all the way round.
 */
export function handRoom({ cam, grip, held }: Scope): cameraTypes.Room {
  const room = eyeRoom(),
    round = held.racks.full !== null && grip.round !== null && byRack(grip.round.about),
    behind = held.racks.full !== null && eyeOf(cam.goal).z > room.z1 + 1;
  return round || behind ? { ...room, z1: FRONT_Z + BEHIND } : room;
}

const dot = (a: freelookTypes.P3, b: Vector3): number => a.x * b.x + a.y * b.y + a.z * b.z;

/** The view from the look's angles that holds the whole box in the part of the screen the HUD leaves free. */
function holding({ stage: { W, H } }: Scope, box: Box3, { yaw, pitch, fov, margin }: Look): OrbitView {
  const i = viewInset.peek(),
    fw = Math.max(50, W - i.left - i.right),
    fh = Math.max(50, H - i.top - i.bottom),
    tan = Math.tan((fov * Math.PI) / 360),
    ty = (tan * margin * fh) / H,
    tx = (tan * margin * fw) / H,
    c = box.getCenter(new Vector3()),
    { right, up, ahead } = axesOf({ yaw, pitch });
  let away = 1;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const o = new Vector3(x, y, z).sub(c);
        const wide = Math.abs(dot(right, o)) / tx,
          tall = Math.abs(dot(up, o)) / ty;
        away = Math.max(away, Math.max(wide, tall) - dot(ahead, o));
      }
    }
  }
  const height = away * 2 * tan,
    k = height / H;
  return panBy(
    { x: c.x, y: c.y, z: c.z, yaw, pitch, fov, height },
    ((i.right - i.left) / 2) * k,
    ((i.top - i.bottom) / 2) * k,
  );
}

/** How far of the way from what it looks at to the eye is still in the room on one axis, 0 to 1. */
function inside(at: number, eye: number, [low, high]: readonly [number, number]): number {
  const end = Math.min(high, Math.max(low, eye));
  return end === eye || Math.abs(eye - at) < 1 ? 1 : Math.max(0.05, (end - at) / (eye - at));
}

/** The same with its eye in the room: where a wall would stop it, a wider lens brings it in. On a narrow screen (a phone held upright) that is not enough: the eye stops at
 * the wall, and the sides of the box are out of the picture. `open`: the back wall gives way. */
export function fitted(s: Scope, box: Box3, { look, open }: { look: Look; open: boolean }): OrbitView {
  const room = eyeRoom(),
    z1 = open ? FRONT_Z + BEHIND : room.z1;
  let v = holding(s, box, look);
  for (let fov = look.fov + 2; fov <= WIDEST; fov += 2) {
    const e = eyeOf(v);
    if (e.x >= room.x0 && e.x <= room.x1 && e.z >= (look.from ?? room.z0) && e.z <= z1) {
      return v;
    }
    v = holding(s, box, { ...look, fov });
  }
  const e = eyeOf(v),
    near = Math.min(inside(v.x, e.x, [room.x0, room.x1]), inside(v.z, e.z, [room.z0, z1]));
  return { ...v, height: v.height * near };
}

/** The view of what is asked. `rear`: from behind; the half rack is where its roll takes it. */
function viewOf(s: Scope, { rack, which, unit }: rackidsTypes.Asked, rear: boolean): OrbitView {
  const device = unit === null ? null : rack.rootAt(unit),
    box = device ? new Box3().setFromObject(device) : rack.shut(new Box3()),
    [front, back] = which === 'full' ? [Math.PI, 2 * Math.PI] : [0, -Math.PI],
    whole = which === 'full' ? LOOKS.rear : LOOKS.halfRear;
  if (which === 'half') {
    box.translate(new Vector3(0, 0, rollLeft(s)));
  }
  const look = device ? { ...DEVICE, yaw: rear ? back : front } : LOOKS[which];
  return fitted(s, box, { look: rear && !device ? whole : look, open: rear && which === 'full' });
}

/** Flies to the rack or the device an id names; false: it names none that stands. `rear`: to its rear, for which the half rack rolls out; for its front it rolls back. */
export function flyToRack(s: Scope, id: string | null, rear = false): boolean {
  const asked = rackAsked(s, id);
  if (!asked) {
    return false;
  }
  if (asked.which === 'half') {
    Object.assign(s.held.racks.roll, { to: Number(rear), rear });
    s.stage.demand.ask();
  }
  flyBack(s, viewOf(s, asked, rear));
  return true;
}

/** The air conditioner with its cord (world). */
const AIRCON_BOX = new Box3(
  new Vector3(COOLER.x - 700, -(COOLER.y + COOLER.h) - 900, FRONT_Z - COOLER.d - 1200),
  new Vector3(COOLER.x + COOLER.w + 700, 300 - COOLER.y, FRONT_Z),
);
/** Flies to the air conditioner, from under it a little to its side. `there`: the eye is as near already, and stays; null: the id is not its, or none hangs. */
export function flyToAir(s: Scope, id: string | null): 'flies' | 'there' | null {
  if (id !== 'aircon' || !s.held.aircon.unit) {
    return null;
  }
  const view = fitted(s, AIRCON_BOX, { look: LOOKS.air, open: false }),
    mid = AIRCON_BOX.getCenter(new Vector3()),
    away = (v: OrbitView): number => mid.distanceTo(eyeOf(v));
  if (away(s.cam.goal) < away(view) * 1.2) {
    return 'there';
  }
  flyBack(s, view);
  return 'flies';
}

/** The walk round a rack from its front to its rear takes this long (s); round the half one the eye goes up over the bed (rad). */
const ROUND_S = 1.5,
  OVER = 0.55;
/** One frame of the walk round a rack: the eye keeps its distance to it, so it goes beside the rack and not through it. */
export function roundStep({ cam, held: { racks } }: Scope, dt: number): void {
  const { round } = racks;
  if (!round || cam.goal !== round.goal) {
    racks.round = null;
    return;
  }
  const { from, to } = round,
    t = Math.min(1, round.t + dt / ROUND_S),
    k = t * t * (3 - 2 * t),
    mix = (a: number, b: number): number => a + (b - a) * k;
  cam.goal = {
    x: mix(from.x, to.x),
    y: mix(from.y, to.y),
    z: mix(from.z, to.z),
    yaw: mix(from.yaw, to.yaw),
    pitch: mix(from.pitch, to.pitch) + round.over * Math.sin(Math.PI * k),
    fov: mix(from.fov, to.fov),
    height: mix(from.height, to.height),
  };
  racks.stop &&= { ...racks.stop, goal: cam.goal };
  racks.round = t < 1 ? { ...round, t, goal: cam.goal } : null;
}

/** The stops of the rack's key, in turn: the full rack's front and its rear, then the half rack's. */
interface Stop {
  id: string;
  rear: boolean;
}

/** The rack's key (K): to the next stop, when the view still stands at the last one; else to the first. Nothing without a rack. */
export function nextRackView(s: Scope): void {
  const { racks } = s.held,
    stops: Stop[] = (['full', 'half'] as const).flatMap((id) =>
      racks[id] ? [false, true].map((rear) => ({ id: `rack.${id}`, rear })) : [],
    ),
    at = racks.stop && s.cam.goal === racks.stop.goal ? racks.stop.k + 1 : 0,
    k = stops.length > 0 ? at % stops.length : 0,
    stop = stops[k],
    from = s.cam.goal;
  if (!stop || !flyToRack(s, stop.id, stop.rear)) {
    return;
  }
  if (stop.rear) {
    const to = s.cam.goal;
    s.cam.goal = from;
    racks.round = { from, to, t: 0, goal: from, over: stop.id === 'rack.half' ? OVER : 0 };
  }
  racks.stop = { k, goal: s.cam.goal };
}
