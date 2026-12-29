// The held plug's frame (plughand3d.ts): on its spring toward the pointer (or a scripted step's goal), turned along its cable, squared to a socket
// near it.
import { MathUtils, Quaternion, Vector2, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { rayWithin } from './cablegeom3d';
import { reachBall } from './cablereach3d';
import { middle, withinCable } from './cablerig3d';
import type * as cablerig3dTypes from './cablerig3d';
import { clearOf, plugBox } from './plugbox';
import { T, V, fall, preSeat, startInsert } from './plughandcore';
import type * as handTypes from './plughandtypes';
import { hover, keepClear } from './plughover';
import { SNAP_PX, snapsAt, snapWeight, springStep } from './plugmotion';
import { chooseSocket } from './plugsocket';

/** The spring that carries the plug to the pointer (per second, critically damped). */
const OMEGA = 25;
/** How far a held plug keeps off the parts and the walls (about half a plug), and the share of its cable's reach it may go out to (the rest is
 *  slack: a cable pulled taut over an edge shakes; at its socket it may use all of it). */
const CLEAR = 80,
  REACH = 0.92;
/** Seconds of a scripted lift away from the socket, a carry to a socket; how far (as a share of the plug's engage) a lifted plug goes. */
const AUTO_LIFT_S = 0.3,
  AUTO_CARRY_S = 0.4,
  AUTO_LIFT = 3.2,
  AUTO_LIFT_MAX = 500;
/** The share of its pull the spring starts with, and the seconds to the whole of it: a plug pulled free does not leap to the pointer. */
const SOFT = 0.2,
  SOFT_S = 0.25;

/** The camera and the canvas' place on screen. */
interface View {
  cam: threeTypes.PerspectiveCamera;
  box: DOMRect;
}
/** The plug's turn this frame, and the share of its cable's reach it may go out to. */
interface Aim {
  turn: threeTypes.Quaternion;
  share: number;
}

/** Where the plug's spring takes it, its turn there, and the spring's pull (per second). */
interface Aimed {
  goal: threeTypes.Vector3;
  turn: threeTypes.Quaternion;
  w: number;
}

/** The held plug's turn: hanging along its cable (which leaves it along the deck toward its grommet, not down through the board), squared to the
 *  socket as it comes near (`w`, 0 to 1). */
function hangingTurn(l: handTypes.Live, w: number): Quaternion {
  const up = V(l.rig.deck.n),
    fixed = V(middle(l.rig.fixed).at),
    m = middle(l.exits),
    toward = fixed.clone().sub(V(l.pose.at)).projectOnPlane(up);
  const along = toward.lengthSq() > 1 ? toward.normalize() : new Vector3(0, -1, 0);
  const back = along.add(new Vector3(0, 0.7, 0)).normalize();
  const hang = new Quaternion().setFromUnitVectors(V(m.dir), back);
  return new Quaternion().slerp(hang, l.free * (1 - w));
}

/** Bring `goal` within the cable's reach. */
function reach(l: handTypes.Live, goal: threeTypes.Vector3, { turn, share }: Aim): void {
  const at = withinCable(l.rig, l.exits, { lengths: l.lengths, at: T(goal), q: turn, share, n: l.rig.deck.n });
  goal.copy(V(at));
}

/** Bring `goal` over the parts in its way, still within the cable's reach. */
function clearParts(l: handTypes.Live, goal: threeTypes.Vector3, turn: threeTypes.Quaternion): void {
  const clear = keepClear(T(goal), l.space, CLEAR);
  goal.copy(V(clear));
  reach(l, goal, { turn, share: REACH });
  // (the whole plug over the desk and off the walls, whatever its size)
  const box = plugBox(l.rig, { root: l.plug, strands: l.exits }),
    whole = clearOf(box, { at: T(goal), q: turn }, { planes: l.space.planes, solids: [] });
  goal.copy(V(whole));
}

/** One step of the plug's spring (`w` per second) toward `goal` and of its turn toward `turn`. */
function spring(l: handTypes.Live, to: Aimed, dt: number): void {
  const p = l.pose.at;
  for (const j of [0, 1, 2] as const) {
    const from = { x: p[j], v: l.vel.getComponent(j) };
    const [x, v] = springStep(from, { goal: to.goal.getComponent(j), w: to.w }, dt);
    p[j] = x;
    l.vel.setComponent(j, v);
  }
  l.pose.q.slerp(to.turn, 1 - Math.exp(-dt * 14));
}

/**
 * The plane a held plug goes on in: along its deck where the eye looks down on it, across the view where the eye looks along it (a cord held over
 * the desk, seen from the side: along the deck a little pointer travel would take it to the eye, or out of the room).
 */
function carryPlane(n: Vector3, cam: threeTypes.PerspectiveCamera): Vector3 {
  const back = cam.getWorldDirection(new Vector3()).negate(),
    faces = back.dot(n),
    down = MathUtils.clamp((Math.abs(faces) - 0.4) / 0.4, 0, 1),
    deck = n.multiplyScalar(faces < 0 ? -down : down);
  return deck.addScaledVector(back, 1 - down).normalize();
}

/**
 * Where the pointer takes the plug: over what is under it, else on at the plug's height over the deck, and always on the pointer's ray: where the cable
 * stops the plug, it comes toward the eye.
 */
function pointerGoal(h: handTypes.HandState, l: handTypes.Live, { cam, box }: View): Vector3 {
  const { n } = l.rig.deck,
    x = ((h.px - box.left) / box.width) * 2 - 1,
    y = -((h.py - box.top) / box.height) * 2 + 1;
  h.ray.setFromCamera(new Vector2(x, y), cam);
  const { origin, direction } = h.ray.ray,
    line = { o: T(origin), d: T(direction) },
    on = hover(line, l.space, { m: CLEAR, up: n }),
    plane = carryPlane(V(n), cam),
    level = h.ray.ray.distanceToPlane(h.plane.setFromNormalAndCoplanarPoint(plane, V(l.pose.at))) ?? Infinity,
    under = on ? V(on).distanceTo(origin) : level;
  // (seen along the deck, what is under the pointer can be far behind the plug: it does not go there)
  const far = Math.abs(plane.dot(V(n))) > 0.999 ? under : Math.min(under, level),
    t = rayWithin(line, far, reachBall(l.rig, l.exits, { lengths: l.lengths, share: REACH }));
  return h.ray.ray.at(t, new Vector3());
}

/** How near (px, on screen) the pointer is to a socket: to the point in front of its mouth, or the mouth itself (a pointer on the socket you see is
 *  near it, whichever way the socket faces). */
function screenDistance(h: handTypes.HandState, l: handTypes.Live, { cam, box }: View) {
  const far = (q: threeTypes.Vector3): number => {
    const s = q.clone().project(cam);
    if (s.z < 1) {
      const x = box.left + ((s.x + 1) / 2) * box.width,
        y = box.top + ((1 - s.y) / 2) * box.height;
      return Math.hypot(h.px - x, h.py - y);
    }
    return Infinity;
  };
  return (seat: cablerig3dTypes.Seat): number => {
    const front = far(preSeat(l, seat));
    return Math.min(front, far(V(seat.at)));
  };
}

/** Whether a drop now plugs in (`near`: the pointer's screen distance to the socket); returns how square to it the plug turns. */
function snap(h: handTypes.HandState, l: handTypes.Live, near: number): number {
  const { canSeat, target } = l.rig;
  l.fresh &&= near <= SNAP_PX;
  h.snapped = canSeat && (snapsAt(near, l.fresh) || (!l.fresh && Boolean(target) && h.over === target));
  if (h.snapped) {
    return 1;
  }
  return canSeat ? snapWeight(near) : 0;
}

/**
 * The player's hold: the plug on its spring toward the pointer, riding over what is under it (a part, the board, the desk), so it never sinks behind
 * the parts it passes or into the tray however slanted the view. Off the walls it goes on at its height over the deck.
 */
function playerHold(h: handTypes.HandState, l: handTypes.Live, { dt, cam }: handTypes.Step): void {
  const view = { cam, box: h.canvas.getBoundingClientRect() },
    goal = pointerGoal(h, l, view),
    dist = screenDistance(h, l, view);
  // (it keeps its choice of socket while it is snapped)
  if (!h.snapped && (l.rig.alts?.length ?? 0) > 0) {
    chooseSocket(l, dist);
  }
  const pre = preSeat(l),
    turn = hangingTurn(l, snap(h, l, dist(l.seat)));
  if (h.snapped) {
    goal.copy(pre);
  }
  // it goes only as far as its cable reaches (all of it at the socket, which its seated length reaches), at its height over the deck, and over
  // the parts in its way
  reach(l, goal, { turn, share: h.snapped ? 1 : REACH });
  if (!h.snapped) {
    clearParts(l, goal, turn);
  }
  // (it takes up the hand's speed as it comes free, with no jerk)
  spring(l, { goal, turn, w: OMEGA * Math.min(1, SOFT + ((1 - SOFT) * l.t) / SOFT_S) }, dt);
}

/** How far a scripted pull lifts a plug off the point in front of its socket: a long one (a wall plug) is clear of it already. */
const liftOf = (engage: number): number => Math.max(engage * 0.15, Math.min(engage * AUTO_LIFT, AUTO_LIFT_MAX));

/** Where a scripted hold takes the plug `u` (0 to 1) of the way through, and how square to its socket. */
function scriptGoal(l: handTypes.Live, auto: handTypes.Auto, u: number): { goal: Vector3; w: number } {
  const { rig } = l,
    e = u * u * (3 - 2 * u),
    pre = preSeat(l);
  if (auto.dir === 'out') {
    return { goal: pre.clone().addScaledVector(V(l.seat.axis), liftOf(rig.engage) * e), w: 1 - e };
  }
  auto.from ??= V(l.pose.at);
  const lift = Math.sin(Math.PI * u) * rig.engage * 0.6;
  const goal = auto.from.clone().lerp(pre, e).addScaledVector(V(rig.deck.n), lift);
  return { goal, w: e };
}

/** The scripted lift or carry is over: the plug falls, or slides in. */
function endScript(h: handTypes.HandState, l: handTypes.Live, auto: handTypes.Auto): void {
  if (auto.dir === 'out') {
    if (auto.t >= AUTO_LIFT_S + 0.04) {
      fall(l);
    }
  } else if (auto.t >= AUTO_CARRY_S + 0.04) {
    h.snapped = true;
    startInsert(l, preSeat(l));
  }
}

/**
 * A scripted hold (no pointer): out, the plug rises straight out of its socket along its axis, hanging more and more by its cable, then falls;
 * in, it is carried over an arc from where it lies to the point in front of its socket, squares up, then slides in as a dropped plug does.
 * The spring, the reach of the cable and the clearance are the player's own, so the cable never stretches or goes through a part.
 */
function scriptHold(h: handTypes.HandState, held: { l: handTypes.Live; auto: handTypes.Auto }, dt: number): void {
  const { l, auto } = held;
  auto.t += dt * auto.speed;
  const out = auto.dir === 'out',
    u = Math.min(1, auto.t / (out ? AUTO_LIFT_S : AUTO_CARRY_S)),
    { goal, w } = scriptGoal(l, auto, u),
    turn = hangingTurn(l, w);
  reach(l, goal, { turn, share: !out && u >= 1 ? 1 : REACH });
  if (!out && u < 1) {
    clearParts(l, goal, turn);
  }
  spring(l, { goal, turn, w: OMEGA }, dt);
  endScript(h, l, auto);
}

export function hold(h: handTypes.HandState, l: handTypes.Live, step: handTypes.Step): void {
  if (h.auto) {
    scriptHold(h, { l, auto: h.auto }, step.dt);
  } else {
    playerHold(h, l, step);
  }
}
