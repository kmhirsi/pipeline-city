// The router as it comes and goes: the body settles on its place while its light comes up, and both are quick on the way out.
// A room that was just loaded, or a new game, shows it where it stands with no motion.
import { joinFrom } from '@/features/board/render/three/drag/join';
import { smooth } from './consts';
import type { Object3D, RoomFrame, RoomParts, Vector3 } from './types';

/** Seconds a body takes to settle, a light to come up or go out, and a body to leave; how high over its place a body starts (units, 23 a mm). */
const SETTLE_S = 0.25,
  LIGHT_S = 0.3,
  LEAVE_S = 0.2,
  LIFT = 320;
/** More ticks than this between two frames: another game was loaded (a slow frame of a fast game has far fewer). */
const JUMP = 400;

/** A frame's step (s), and whether what changed in it shows at once (`calm`). */
interface Pace {
  dt: number;
  calm: boolean;
}

/** A body that comes to its place, or leaves it: what it is, since when (s), where it stands, and its way on from the drop. */
interface Body {
  is: string;
  t: number;
  home: Vector3 | null;
  join: ReturnType<typeof joinFrom>;
}

/** Puts the router's body `root` where it is now: `is` says which router stands ('': none). True while it shows. */
function stepBody(b: Body, root: Object3D, { is, dt, calm }: Pace & { is: string }): boolean {
  b.home ??= root.position.clone();
  root.position.copy(b.home);
  b.t += dt;
  if (is !== b.is) {
    b.is = is;
    b.t = 0;
    // (dropped by hand: it goes on from there)
    b.join = calm || is === '' ? undefined : joinFrom([root], 'router');
  }
  if (calm) {
    b.t = Infinity;
  }
  if (is === '') {
    root.position.y += LIFT * smooth(0, LEAVE_S, b.t);
    return b.t < LEAVE_S;
  }
  if (b.join) {
    b.join(b.t);
  } else {
    root.position.y += LIFT * (1 - smooth(0, SETTLE_S, b.t));
  }
  return true;
}

/** A light on its way from its level `k` (0 out, 1 full) to on or off. */
function stepLight(k: number, on: boolean, { dt, calm }: Pace): number {
  const to = on ? 1 : 0,
    step = calm ? 1 : dt / LIGHT_S;
  return k + Math.max(-step, Math.min(step, to - k));
}

/** The router of a room, its light's level, and the game's tick at its last frame. */
interface Arrivals {
  tick: number | null;
  router: Body;
  status: number;
}

const all = new WeakMap<RoomParts, Arrivals>();

/** What shows of the router at a frame: its body, and its lights' share (0 to 1). */
export interface Shown {
  router: boolean;
  status: number;
}

/** The router at frame `f`: its body takes its place, and what shows of it is told. */
export function arriveStep(room: RoomParts, f: RoomFrame, dt: number): Shown {
  const a = all.get(room) ?? { tick: null, router: { is: '', t: Infinity, home: null, join: undefined }, status: 0 };
  all.set(room, a);
  const tick = f.tick ?? null,
    pace: Pace = { dt, calm: tick === null || a.tick === null || tick < a.tick || tick > a.tick + JUMP };
  a.tick = tick;
  a.status = stepLight(a.status, f.router > 0, pace);
  return {
    router: stepBody(a.router, room.routerBody, { is: f.router > 0 ? `${f.router}` : '', ...pace }),
    status: smooth(0, 1, a.status),
  };
}
