// How far a draggable cable's plug reaches (cablerig3d.ts): within its strands' lengths, how far it may turn, and where it lies when it is loose.
import { Vector3 } from 'three';
import type * as threeTypes from 'three';
import { dist } from '@/core/render/three/rope';
import type * as ropeTypes from '@/core/render/three/rope';
import { T, V, middle, withinReach } from './cablegeom3d';
import type * as cablegeom3dTypes from './cablegeom3d';
import type { CableRig } from './cablerig3d';
import { clearOf } from './plugbox';
import type * as plugboxTypes from './plugbox';
import type * as wires3dTypes from './wires3d';

/**
 * A plug's place `at` (turned `q`) pulled back toward its cable's fixed ends until no strand spans more than `share` of what it has between its
 * straight leads (`lengths` less a lead at each end): a plug goes only as far as its cable reaches. With `n`, as `withinReach`.
 */
export function withinCable(
  rig: CableRig,
  exits: readonly ropeTypes.RopeEnd[],
  {
    lengths,
    at,
    q,
    share = 1,
    n,
  }: {
    lengths: readonly number[];
    at: ropeTypes.V3;
    q: threeTypes.Quaternion;
    share?: number;
    n?: ropeTypes.V3 | undefined;
  },
): ropeTypes.V3 {
  const p = V(at),
    seat = V(rig.seat.at),
    { lead } = rig,
    b = new Vector3();
  // rounds until it holds: the strands at a wide comb's far ends pull it opposite ways (a tall grommet slot, a plug turned across it)
  for (let k = 0; k < 16; k++) {
    let most = 0;
    for (const [i, e] of exits.entries()) {
      const f = rig.fixed[i];
      if (!f) {
        break;
      }
      const from: ropeTypes.V3 = [f.at[0] + f.dir[0] * lead, f.at[1] + f.dir[1] * lead, f.at[2] + f.dir[2] * lead];
      b.copy(V(e.at)).sub(seat).addScaledVector(V(e.dir), lead).applyQuaternion(q).add(p);
      const reach = Math.max(0, (lengths[i] ?? 0) - 2 * lead) * share,
        held = withinReach(T(b), from, { reach, n }),
        d = V(held).sub(b);
      p.add(d);
      most = Math.max(most, d.length());
    }
    if (most < 0.5) {
      break;
    }
  }
  return T(p);
}

/** How far the farthest of some ends is from their middle. */
function spread(ends: readonly ropeTypes.RopeEnd[]): number {
  const m = middle(ends).at;
  return Math.max(...ends.map((e) => dist(e.at, m)));
}

/** The ball a held plug stays in, however it turns (`rayWithin`): `share` of its shortest strand's reach round where its cable starts. */
export function reachBall(
  rig: CableRig,
  exits: readonly ropeTypes.RopeEnd[],
  { lengths, share }: { lengths: readonly number[]; share: number },
): cablegeom3dTypes.Ball {
  const { lead } = rig,
    start = middle(rig.fixed),
    end = middle(exits),
    at = T(V(start.at).addScaledVector(V(start.dir), lead)),
    off = V(end.at).sub(V(rig.seat.at)).addScaledVector(V(end.dir), lead);
  const room = (Math.min(...lengths) - 2 * lead) * share;
  return { at, r: Math.max(lead, room - spread(rig.fixed) - spread(exits) - off.length()) };
}

/** How long a loose cable's spine is, from its strands' middle to its plug's: the shortest strand less both ends' spread, so every strand reaches. */
export function spineLength(rig: CableRig, exits: readonly ropeTypes.RopeEnd[], lengths: readonly number[]): number {
  return Math.max(rig.lead * 3, Math.min(...lengths) - spread(rig.fixed) - spread(exits) - rig.lead);
}

/**
 * How far a plug may turn from its seated turn (0 to 1): all the way on one strand, less on a wide comb, not at all when the comb is as wide as
 * its strands are long (the 24-pin out of its tall slot beside the socket: turned across the slot, its end strands could not reach).
 */
export function freedom(rig: CableRig, exits: readonly ropeTypes.RopeEnd[], lengths: readonly number[]): number {
  const wide = spread(rig.fixed) + spread(exits),
    room = Math.max(1, Math.min(...lengths) - 2 * rig.lead);
  return Math.min(1, Math.max(0, 1 - wide / room));
}

/** What a loose cable's spine hangs in: its walls and parts, and its deck (the plug at its tip lies in front of the board, never in the tray). */
export const spineEnv = (rig: CableRig): wires3dTypes.Env => ({
  planes: [...rig.env.planes, rig.deck],
  solids: rig.env.solids,
});

/** The bodies as they are, without what a hung cable alone keeps off (`Solid.extra`): a hand and a plug go there. */
export function asTheyAre<E extends { solids: ropeTypes.Solid[] }>(env: E): E {
  const solids = env.solids.map(({ min, max, extra = 0 }): ropeTypes.Solid => ({
    min,
    max: [max[0], max[1], max[2] - extra],
  }));
  return { ...env, solids };
}

/** The rounds a loose plug's place is settled in: out of what it lies on, back within its cable's reach. */
const ROUNDS = 5;

/**
 * Where a loose plug at `pose` lies: its whole box (`box`) in front of its deck, off the walls and out of the parts, and within its cable's reach (at
 * its height over the deck). Between the two, the box has the last word: no plug stands in a solid thing.
 */
export function looseAt(
  rig: CableRig,
  exits: readonly ropeTypes.RopeEnd[],
  { lengths, pose, box }: { lengths: readonly number[]; pose: cablegeom3dTypes.Pose; box: plugboxTypes.PlugBox },
): ropeTypes.V3 {
  const all = asTheyAre(spineEnv(rig)),
    { q } = pose;
  let { at } = pose;
  for (let k = 0; k < ROUNDS; k++) {
    const clear = clearOf(box, { at, q }, all),
      near = withinCable(rig, exits, { lengths, at: clear, q, n: rig.deck.n });
    at = near;
    if (dist(near, clear) < 0.5) {
      break;
    }
  }
  return clearOf(box, { at, q }, all);
}
