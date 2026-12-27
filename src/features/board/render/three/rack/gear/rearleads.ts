// The leads at the rear of a rack (docs/render/rack.md "The gear"): from each server through its cable arm, the power to the strips, the network up the west post
// to the patch panel. Each has a lane of its own from end to end, so none meets another: the sums say which one turns first at each corner. Pure, in mm.
import { serverPorts } from '../ports';
import { ARM, LANES } from './arm';
import { armWay } from './armlead';
import { bendOf, sag } from './bends';
import type * as bendsTypes from './bends';
import { BACK, UP, exitOf, pulled } from './lead';
import { swung } from '../armaside';
import type * as leadTypes from './lead';
import { chassisOf, seatOf, serversOf, uprightAt, wiredOf } from './layout';
import type * as layoutTypes from './layout';
import { alongPanel } from './panelleads';
import type * as panelTypes from './panelleads';
import { COLUMN, DATA_R, POWER_R, TONES, columnX, rowZ } from './rearlanes';
import { FLAT, FLAT_OUTLET_Y, UPRIGHT, outletsAcross, outletsUp } from './sizes';

type V3 = layoutTypes.V3;

/** Where a server and its lanes are in the rack. */
interface Place {
  /** Its index from the lowest, its floor, its rear at home, how far out it is (mm). */
  j: number;
  y: number;
  home: number;
  chassis: { d: number; pull: number };
  /** The strip that it is on is over it, so its power leads go up at once: its place under the strip (0: the nearest). Null: the strip is under it, or beside the posts. */
  under: number | null;
}
function placesOf(plan: layoutTypes.GearPlan): Place[] {
  const strip = plan.gear.find((g) => g.kind === 'strip');
  return serversOf(plan).map((g, j) => {
    const chassis = chassisOf(plan, g),
      y = seatOf(g);
    return {
      j,
      y,
      home: plan.rack.rail - chassis.d,
      chassis,
      under: strip && strip.unit > g.unit ? Math.floor((strip.unit - g.unit - 1) / 2) : null,
    };
  });
}

const POWER_BEND = bendOf({ r: POWER_R }),
  DATA_BEND = bendOf({ r: DATA_R });
/** Where a lead has left its arm: it turns there to the rear or goes on to the west. A power lead that turns down at once does so a little before. */
export const LEAVE = -184;
const LEAVE_DOWN = -176;

/** How a server's rear stands: how far it is out, its arm aside, its leads off (`LeadPose`). */
interface Rear {
  out: number;
  aside: number;
  off: readonly [number, number, number];
}
const HOME: Rear = { out: 0, aside: 0, off: [0, 0, 0] };
const rearOf = ({ j }: Place, { servers, cords }: leadTypes.LeadPose): Rear => ({
  ...HOME,
  ...cords?.[j],
  out: servers[j] ?? 0,
});

/** The way through the arm in the lane `k`, in the rack's frame; `join`: where it comes onto the arm (mm behind the first strap). */
function throughArm(
  { j, y, home, chassis, under }: Place,
  { k, join }: { k: number; join: number },
  { out, aside }: Rear,
): bendsTypes.Corner[] {
  const power = k < 2,
    leave = power && home < 80 && (j === 0 || under !== null) ? LEAVE_DOWN : LEAVE - 8 * out,
    lead = { y: LANES[k] ?? ARM.y, bend: power ? POWER_BEND : DATA_BEND, join, leave };
  return armWay(out, chassis, lead).map(([x, dy, z]) => {
    const [ax, az] = aside > 0 ? swung([x, z], aside) : [x, z];
    return [ax, y + dy, home + az];
  });
}

/** A server's own mouth in the rack's frame. */
function mouth({ y, home, chassis }: Place, port: V3, out: number): V3 {
  return [port[0], y + port[1], home + chassis.d + port[2] + out * chassis.pull];
}

/** Out of its inlet a plug hangs beside the way of its supply: so far to the west of it, lower (the upper one's), and to the rear (mm). */
export const HANGS = { west: 84, drop: 16, far: 40 } as const;
/** So far off its jack a network plug hangs, and so much lower (mm). */
export const JACK_OFF = { far: 26, drop: 6 } as const;
/** The plug in the lower (0) or the upper (1) supply's inlet, or off it: its lead leaves to the west. */
function inletPlug(p: Place, k: 0 | 1, { out, off }: Rear): leadTypes.PlugAt {
  const { inlets } = serverPorts(p.chassis),
    { [k]: u } = off,
    plug: leadTypes.PlugAt = { kind: 'c13', tone: TONES.cord, at: mouth(p, inlets[k], out), out: BACK, up: UP };
  if (u === 0) {
    return plug;
  }
  // (straight out of the inlet first, then aside)
  const { at } = pulled(plug, u, { far: HANGS.far, drop: k * HANGS.drop }),
    then = Math.max(0, u * 1.8 - 0.8);
  return { ...plug, at: [at[0] - HANGS.west * then * then * (3 - 2 * then), at[1], at[2]] };
}

/** The free loop of each power lead: how high and how far off the server's rear it runs, and where it joins the arm. The upper one goes round the lower one. */
const LOOP = [
  { y: 3.4, off: 5.5, join: 11 },
  { y: 10, off: 8.6, join: 24 },
] as const;

/** From the inlet down along the server's rear, up in a loop onto the arm, and through it. */
function powerRun(p: Place, k: 0 | 1, pose: leadTypes.LeadPose): bendsTypes.Corner[] {
  const rear = rearOf(p, pose),
    { out } = rear,
    at = exitOf(inletPlug(p, k, rear)),
    { off, join } = LOOP[k],
    y = p.y + LOOP[k].y,
    // (a plug that is off its inlet takes the loop back with it)
    near = p.home + out * p.chassis.pull - off,
    z = rear.off[k] > 0 ? Math.min(near, near + (at[2] + 12 - near) * rear.off[k]) : near,
    arm = throughArm(p, { k, join }, rear),
    // (the loop's foot is under the place where the lead joins the folded arm, and stays there)
    [foot = at] = throughArm(p, { k, join }, { ...HOME, aside: rear.aside }),
    low = at[0] - 40 - (at[1] - y) * 0.9;
  if (rear.aside > 0.02) {
    // (the arm is off the server: the lead hangs from the plug to it)
    return [at, [at[0] - 34, at[1] - 4, at[2]], ...arm];
  }
  return [at, [at[0] - 34, at[1] - 1, at[2]], [low, y, z], [foot[0], y, z], ...arm];
}

/** The outlet of a strip nearest to a height, each taken once. */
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

/** Behind a short server the leads go free from its arm to the rear, in clips at a quarter and three quarters of the way, and hang between them. */
export const clipsOf = (free: number): number[] => (free > 80 ? [0.8, 0.2].map((s) => free * s) : []);
export function toRear(y: number, free: number): bendsTypes.Corner[] {
  const [a, b] = clipsOf(free).map((z): bendsTypes.Corner => [LEAVE, y, z, 300]);
  return a && b ? [a, sag(a, b, 5), b] : [];
}

/** To the upright strips: round the west post in one sweep behind it, the upper supply's over the lower one's to the strip farther out, then into its outlet. */
function toUpright(p: Place, k: 0 | 1, at: V3): bendsTypes.Corner[] {
  const y = p.y + LANES[k],
    free = p.home + ARM.outer - ARM.off,
    z = UPRIGHT.z - 78;
  return [
    ...toRear(y, free),
    free > 80 ? [LEAVE, y, z] : [-231, y, z],
    ...(k === 1 ? [sag([-231, y, z], [at[0] + 26, y, z], 1.5)] : []),
    [at[0], at[1], z],
  ];
}

/** To the 1 unit strip: down the west side, each in its column, then east under the servers and up into its outlet. */
function toFlat(p: Place, k: 0 | 1, { at, foot }: { at: V3; foot: number }): bendsTypes.Corner[] {
  const n = p.j * 2 + k,
    x = COLUMN.down.at(n) ?? 0,
    y = foot + 7 - 8 * n,
    { z } = COLUMN;
  return [
    [x, p.y + LANES[k], z],
    [x, y, z],
    [at[0], y, z],
    [at[0], at[1], at[2] - 53],
  ];
}

/**
 * To a 1 unit strip over the servers: up inside the post, each server in a plane of its own (the lowest the farthest in, so none crosses the way in of one over
 * it), then east behind the strip, the lead of the nearest outlet over the next, and round into it.
 */
function upToFlat({ y: floor, under }: Place, k: 0 | 1, at: V3): bendsTypes.Corner[] {
  const n = (under ?? 0) * 2 + k,
    x = k === 0 ? -219.8 : -213.6,
    z = 3.2 + 7.4 * Math.min(2, under ?? 0),
    y = at[1] + 6 - 6.2 * n;
  return [
    [x, floor + LANES[k], z],
    [x, y, z],
    [at[0], y, COLUMN.z],
    [at[0], at[1], at[2] - 53],
  ];
}

/** The outlet `k` of the 1 unit strip in the rack's frame (its face looks to the rear, so it counts from the east). */
export const flatOutlet = (foot: number, k: number): V3 => [-(outletsAcross()[k] ?? 0), foot + FLAT_OUTLET_Y, FLAT.z];

/** The two power leads of every server. */
export function powerLeads(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const pick = outletFor(plan),
    flat = plan.gear.find((g) => g.kind === 'strip');
  return placesOf(plan).flatMap((p) =>
    ([0, 1] as const).map((k): leadTypes.Lead => {
      const foot = flat ? seatOf(flat) : 0,
        at = flat
          ? flatOutlet(foot, FLAT.n - 2 - (p.under ?? p.j) * 2 - k)
          : pick(k === 0 ? 'a' : 'b', p.y + (k === 0 ? 26 : LANES[1])),
        plug = stripPlug(at, k === 0 ? TONES.a : TONES.b),
        down = flat ? toFlat(p, k, { at, foot }) : toUpright(p, k, at),
        rest = p.under === null ? down : upToFlat(p, k, at);
      return {
        name: `power ${p.j}${k === 0 ? 'a' : 'b'}`,
        r: POWER_R,
        tone: TONES.cord,
        bend: POWER_BEND,
        moves: p.j,
        shape: (pose) => ({
          way: [...powerRun(p, k, pose), ...rest, exitOf(plug)],
          plugs: [inletPlug(p, k, rearOf(p, pose)), plug],
        }),
      };
    }),
  );
}

/** Where the network leads leave the west riser's columns for the panel: over the last server's lanes, or a hand under the panel. */
export const riserTop = (plan: layoutTypes.GearPlan, foot: number): number => {
  const last = wiredOf(plan).at(-1);
  return Math.max(last ? seatOf(last) + LANES[4] : 0, foot - 110);
};

/** A network lead: up out of the server's jack onto its arm, through it, up the riser and along the back of the panel to its jack. */
function dataLead(
  p: Place,
  a: number,
  { port, x, foot, rail, top }: panelTypes.PanelBack & { port: V3; x: number; top: number },
): leadTypes.Lead {
  const k = 4 - a,
    { [k]: lane = 0 } = LANES,
    y = p.y + lane,
    tone = a === 2 ? TONES.management : TONES.lan,
    free = p.home + ARM.outer - ARM.off,
    col = columnX(a),
    // (behind the bracket of the arm, and behind the rows of the servers under this one from their first column on)
    z = Math.min(COLUMN.z, rowZ(p.j) + ((rowZ(p.j) - free) * (columnX(0) - col)) / (LEAVE - columnX(0))),
    { way: back, plug: end } = alongPanel({ j: p.j, a, x, tone }, { foot, rail }),
    fixed: bendsTypes.Corner[] = [
      ...(free > 80 ? [...toRear(y, free), [LEAVE, y, z] as const] : []),
      [col, y, z],
      ...(y + 70 < top ? [[col, y + 60, rowZ(p.j)] as const, [col, top, rowZ(p.j)] as const] : []),
      ...back,
    ];
  return {
    name: `data ${p.j}.${a}`,
    r: DATA_R,
    tone,
    bend: DATA_BEND,
    moves: p.j,
    shape: (pose) => {
      const rear = rearOf(p, pose),
        // (the two jacks' leads are the server's network cable; the management's stays in)
        plug = pulled(
          { kind: 'rj45up', tone, at: mouth(p, port, rear.out), out: BACK, up: UP },
          a < 2 ? rear.off[2] : 0,
          JACK_OFF,
        ),
        from = exitOf(plug),
        arm = throughArm(p, { k, join: 24 + a * 2 }, rear);
      return { way: [from, [from[0], y, from[2]], ...arm, ...fixed], plugs: [plug, end] };
    },
  };
}

/** Which jack of the panel the lead `a` of the server `j` takes: along the panel's back the bundle's front lead leaves it first. */
export const jackOf = (j: number, a: number): number => j * 3 + 2 - a;

/** Every server's three network leads (its two network jacks', the management's) to the backs of the panel's jacks: `jackX(k)` is the place of the k-th lead's. */
export function dataLeads(
  plan: layoutTypes.GearPlan,
  { foot, jackX }: { foot: number; jackX: (k: number) => number },
): leadTypes.Lead[] {
  const top = riserTop(plan, foot);
  return placesOf(plan)
    .slice(0, wiredOf(plan).length)
    .flatMap((p) => {
      const { lan, management } = serverPorts(p.chassis);
      return [lan[0], lan[1], management].map((port, a) =>
        dataLead(p, a, { port, x: jackX(jackOf(p.j, a)), foot, rail: plan.rack.rail, top }),
      );
    });
}
