// The leads at the rear of a rack (docs/render/rack.md "The gear"): from each server through its cable arm, the power to the strips, the network up the west post
// to the patch panel. Each has a lane of its own from end to end, so none meets another: the sums say which one turns first at each corner. Pure, in mm.
import { serverPorts } from '../ports';
import { ARM, LANES, armPath } from './arm';
import { BACK, UP, exitOf } from './lead';
import type * as leadTypes from './lead';
import { chassisOf, seatOf, serversOf, uprightAt } from './layout';
import type * as layoutTypes from './layout';
import { FLAT, FLAT_OUTLET_Y, UPRIGHT, outletsAcross, outletsUp } from './sizes';

type V3 = layoutTypes.V3;

/** The radius of a power lead and of a network lead (mm), the pitch of the network leads in a bundle. */
export const POWER_R = 3.6,
  DATA_R = 2.75,
  PITCH = 5.7;
/** The colours: the plugs of the strips A and B, the cords, the servers' network leads, the management's, the house's. */
export const TONES = {
  a: 0x2f_63_c8,
  b: 0xc2_3a_3a,
  cord: 0x1d_1e_22,
  lan: 0x2f_63_c8,
  management: 0xd4_af_5f,
  house: 0x95_9a_a3,
} as const;

/** The servers that have leads to the panel, from the lowest: three each fill its 24 jacks. */
export const WIRED = 8;

/** The west riser behind the post's flange: the first column's x and the first row's z (a server has a row, its three leads the columns). */
const RISER = { x: -229, z: -6.5 } as const;
export const rowZ = (j: number): number => RISER.z - PITCH * j;
export const columnX = (a: number): number => RISER.x - PITCH * a;

/** Where a server and its lanes are in the rack. */
interface Place {
  /** Its index from the lowest, its floor, its rear at home, how far out it is (mm). */
  j: number;
  y: number;
  home: number;
  chassis: { d: number; pull: number };
}
const placesOf = (plan: layoutTypes.GearPlan): Place[] =>
  serversOf(plan).map((g, j) => {
    const chassis = chassisOf(plan, g);
    return { j, y: seatOf(g), home: plan.rack.rail - chassis.d, chassis };
  });

/** The way through the arm of the lane `k`, in the rack's frame. */
const throughArm = ({ y, home, chassis }: Place, k: number, out: number): V3[] =>
  armPath(out, LANES[k] ?? ARM.y, chassis).map(([x, dy, z]) => [x, y + dy, home + z]);

/** A server's own mouth in the rack's frame. */
function mouth({ y, home, chassis }: Place, port: V3, out: number): V3 {
  return [port[0], y + port[1], home + chassis.d + port[2] + out * chassis.pull];
}

/** The plug in the lower (0) or the upper (1) supply's inlet: its lead leaves to the west. */
function inletPlug(p: Place, k: 0 | 1, out: number): leadTypes.PlugAt {
  const { inlets } = serverPorts(p.chassis);
  return { kind: 'c13', tone: TONES.cord, at: mouth(p, inlets[k], out), out: BACK, up: UP };
}

/** From the inlet along the server's rear, round the west end into the arm, and out of it at the rack's pivot. */
function powerRun(p: Place, k: 0 | 1, pose: leadTypes.LeadPose): V3[] {
  const out = pose.servers[p.j] ?? 0,
    at = exitOf(inletPlug(p, k, out)),
    lane = p.y + LANES[k],
    x = -213;
  return [
    at,
    [60, at[1], at[2]],
    [-90, (at[1] + lane) / 2, at[2]],
    [x, lane, at[2]],
    [x, lane, at[2] - 24],
    ...throughArm(p, k, out),
  ];
}

/** The strip B's or A's outlet nearest under a height, each taken once. */
function outletFor(plan: layoutTypes.GearPlan): (name: 'a' | 'b', y: number) => V3 {
  const up = uprightAt(plan),
    free = { a: up ? outletsUp(up.len) : [], b: up ? outletsUp(up.len) : [] };
  return (name, y) => {
    const list = free[name],
      foot = up?.y ?? 0,
      best = list.toSorted((m, n) => Math.abs(foot + m - y) - Math.abs(foot + n - y))[0] ?? 0;
    free[name] = list.filter((v) => v !== best);
    return [UPRIGHT.x[name], foot + best, UPRIGHT.z];
  };
}

const stripPlug = (at: V3, tone: number): leadTypes.PlugAt => ({ kind: 'c14', tone, at, out: BACK, up: UP });

/** To the upright strips: round the west post, the upper supply's over the lower one's to the strip farther out, then down to its outlet. */
function toUpright(p: Place, k: 0 | 1, at: V3): V3[] {
  const y = p.y + LANES[k],
    { z } = UPRIGHT;
  return [
    [-207, y, p.home + ARM.outer - ARM.off],
    [-207, y, -48],
    [UPRIGHT.x.a + 22, y, z - 54],
    [at[0], y, z - 62],
    [at[0], at[1], z - 74],
  ];
}

/** To the 1 unit strip: down the west side, each in its column, then east under the servers and up into its outlet. */
function toFlat(p: Place, k: 0 | 1, { at, foot }: { at: V3; foot: number }): V3[] {
  const n = p.j * 2 + k,
    x = [-208, -215.6, -229.6, -237.2, -222.6, -244.6][n] ?? -244.6,
    z = [-14, -15.4, -18][p.j] ?? -18,
    y = foot + 7 - 8 * n;
  return [
    [x, p.y + LANES[k], z],
    [x, y, z],
    [at[0], y, z],
    [at[0], at[1], z],
  ];
}

/**
 * To a 1 unit strip over the servers: up inside the post, each server in a plane of its own (the lowest the farthest in, so none crosses the way in of one over
 * it), then east under the outlets and up into its own.
 */
function upToFlat(p: Place, k: 0 | 1, { at, foot }: { at: V3; foot: number }): V3[] {
  const x = k === 0 ? -216 : -209,
    y = k === 0 ? foot + 5 : foot - 3,
    z = Math.max(3.2, 18 - 7.4 * p.j);
  return [
    [x, p.y + LANES[k], z],
    [x, y, z],
    [at[0], y, z],
    [at[0], at[1], z],
  ];
}

/** The outlet `k` of the 1 unit strip in the rack's frame (its face looks to the rear, so it counts from the east). */
export const flatOutlet = (foot: number, k: number): V3 => [-(outletsAcross()[k] ?? 0), foot + FLAT_OUTLET_Y, FLAT.z];

/** The two power leads of every server. */
export function powerLeads(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const pick = outletFor(plan),
    flat = plan.gear.find((g) => g.kind === 'strip'),
    on = (p: Place, k: 0 | 1, end: { at: V3; foot: number }): V3[] => {
      if (!flat) {
        return toUpright(p, k, end.at);
      }
      return end.foot > p.y ? upToFlat(p, k, end) : toFlat(p, k, end);
    };
  return placesOf(plan).flatMap((p) =>
    ([0, 1] as const).map((k): leadTypes.Lead => {
      const foot = flat ? seatOf(flat) : 0,
        at = flat ? flatOutlet(foot, FLAT.n - 1 - p.j * 2 - k) : pick(k === 0 ? 'a' : 'b', p.y - 10),
        plug = stripPlug(at, k === 0 ? TONES.a : TONES.b);
      return {
        name: `power ${p.j}${k === 0 ? 'a' : 'b'}`,
        r: POWER_R,
        tone: TONES.cord,
        bend: 13,
        moves: p.j,
        shape: (pose) => ({
          way: [...powerRun(p, k, pose), ...on(p, k, { at, foot }), exitOf(plug)],
          plugs: [inletPlug(p, k, pose.servers[p.j] ?? 0), plug],
        }),
      };
    }),
  );
}

/** Where the leads run along the back of the patch panel: the row `j`'s z, the lane `a`'s height over the panel's foot, and the punch-down blocks' face. */
export const LACING = { z: -62, y: 9 } as const;
/** Where the row `j` of the riser turns to the front, across. */
export const turnX = (j: number): number => -212 + PITCH * j;
const PUNCH = { y: 20, z: -45.5 } as const;

/** From the riser's row `j`, lane `a`, to the back of the panel's jack at `x`. */
export function alongPanel(
  { j, a, x }: { j: number; a: number; x: number },
  { foot, rail }: { foot: number; rail: number },
): V3[] {
  const y = foot + LACING.y + PITCH * a,
    z = rail + LACING.z - PITCH * j,
    turn = turnX(j);
  return [
    [turn, y, rowZ(j)],
    [turn, y, z],
    [x, y, z],
    // (forward under the lanes that go on, then up)
    [x, y, rail + PUNCH.z - 6],
    [x, foot + PUNCH.y, rail + PUNCH.z - 6],
    [x, foot + PUNCH.y, rail + PUNCH.z],
  ];
}

/** A network lead: from the server's jack up between the links into its lane, through the arm, up the riser and along the back of the panel to its jack. */
function dataLead(
  p: Place,
  a: number,
  { port, x, foot, rail }: { port: V3; x: number; foot: number; rail: number },
): leadTypes.Lead {
  const lane = 4 - a,
    y = p.y + (LANES[lane] ?? 0),
    tone = a === 2 ? TONES.management : TONES.lan,
    end: leadTypes.PlugAt = { kind: 'none', tone, at: [x, foot + PUNCH.y, rail + PUNCH.z], out: BACK, up: UP },
    fixed: V3[] = [
      [-207, y, p.home + ARM.outer - ARM.off],
      [-207, y, rowZ(p.j)],
      [columnX(a), y, rowZ(p.j)],
      [columnX(a), foot + LACING.y + PITCH * a, rowZ(p.j)],
      ...alongPanel({ j: p.j, a, x }, { foot, rail }),
    ];
  return {
    name: `data ${p.j}.${a}`,
    r: DATA_R,
    tone,
    bend: 11,
    moves: p.j,
    shape: (pose) => {
      const out = pose.servers[p.j] ?? 0,
        at = mouth(p, port, out),
        plug: leadTypes.PlugAt = { kind: 'rj45', tone, at, out: BACK, up: UP },
        [first = at, ...arm] = throughArm(p, lane, out),
        [bx, , bz] = arm[0] ?? first,
        // (where the leads on the inner link are at `x`: this one goes up behind them, and joins them over the power leads)
        linkZ = (to: number): number => first[2] + ((to - first[0]) * (bz - first[2])) / (bx - first[0]),
        join = Math.max(at[0] + 4, first[0]),
        z = Math.min(at[2] - 47, linkZ(at[0]) - 9),
        rise: V3[] = [exitOf(plug), [at[0], at[1], z], [at[0], y, z], [join, y, linkZ(join)]];
      return { way: [...rise, ...arm, ...fixed], plugs: [plug, end] };
    },
  };
}

/** Every server's three network leads (its two network jacks', the management's) to the backs of the panel's jacks: `jackX(k)` is the place of the k-th lead's. */
export function dataLeads(
  plan: layoutTypes.GearPlan,
  { foot, jackX }: { foot: number; jackX: (k: number) => number },
): leadTypes.Lead[] {
  return placesOf(plan)
    .slice(0, WIRED)
    .flatMap((p) => {
      const { lan, management } = serverPorts(p.chassis);
      return [lan[0], lan[1], management].map((port, a) =>
        dataLead(p, a, { port, x: jackX(p.j * 3 + a), foot, rail: plan.rack.rail }),
      );
    });
}
