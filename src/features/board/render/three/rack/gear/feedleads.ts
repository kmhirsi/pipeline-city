// The power leads of a rack that are no server's (docs/render/rack.md "The gear"). Pure, in mm, in the rack's frame.
import { BATTERY_INLET, BATTERY_OUTLETS } from './batteryshell';
import { bendOf, sag } from './bends';
import type * as bendsTypes from './bends';
import { BACK, DOWN, UP, WEST, exitOf, pulled } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf, uprightAt } from './layout';
import type * as layoutTypes from './layout';
import { flatOutlet, toRear } from './rearleads';
import { COLUMN, POWER_R, TONES } from './rearlanes';
import { FLAT, FLAT_CORD, UPRIGHT, outletsUp } from './sizes';

type V3 = layoutTypes.V3;
/** The rear of the battery supply and of the switch behind the posts' face, and the switch's inlet (mm). */
const BATTERY_D = 376,
  SWITCH_D = 241.6,
  SWITCH_IN = { x: 176, y: 22 } as const;

/** A lead of the battery supply or of the switch whose near plug can be pulled. */
interface FeedShape {
  name: string;
  plug: leadTypes.PlugAt;
  far: leadTypes.PlugAt;
  moves: 'switch' | 'battery';
  /** Its corners between the two plugs, by where it leaves the near one. */
  way: (from: V3) => bendsTypes.Corner[];
}
const BEND = bendOf({ r: POWER_R });
const feed = ({ name, plug, far, moves, way }: FeedShape): leadTypes.Lead => ({
  name,
  r: POWER_R,
  tone: TONES.cord,
  bend: BEND,
  moves,
  shape: (pose) => {
    const now = pulled(plug, pose[moves], { far: 18, drop: 5 }),
      from = exitOf(now);
    return { way: [from, ...way(from), exitOf(far)], plugs: [now, far] };
  },
});
const plug = (kind: leadTypes.PlugKind, at: V3, o: Partial<leadTypes.PlugAt> = {}): leadTypes.PlugAt => ({
  kind,
  tone: TONES.cord,
  at,
  out: BACK,
  up: UP,
  ...o,
});

const wallPlug = ({ at, out, up = UP }: layoutTypes.WallPoint): leadTypes.PlugAt => plug('wall', at, { out, up });

/** Where a lead lies on the floor: its middle line. */
const FLOOR = 4;
/** From the floor in front of a wall socket up in one sweep, then in a curve into its plug. */
function toWall(wall: leadTypes.PlugAt): bendsTypes.Corner[] {
  const [x, y, z] = exitOf(wall),
    out = z + 34;
  return [
    [x, FLOOR, out],
    [x, y, out],
  ];
}

/** The battery supply's own lead: down out of its angled plug to the floor, and along it to the wall. */
function batteryIn(plan: layoutTypes.GearPlan, y: number, rear: number): leadTypes.Lead {
  const wall = wallPlug(plan.ways.a),
    // (it lies on its side: the lead leaves downward)
    inlet = plug('c13', [BATTERY_INLET.x, y + BATTERY_INLET.y, rear], { up: WEST });
  return feed({
    name: 'battery in',
    plug: inlet,
    far: wall,
    moves: 'battery',
    way: ([x, , z]) => [[x, FLOOR, z], ...toWall(wall)],
  });
}
/** From an outlet of the battery supply to the strip that it feeds: the 1 unit strip over it, or strip A beside the west rear post. */
function stripA(plan: layoutTypes.GearPlan, y: number, rear: number): leadTypes.Lead[] {
  const flat = oneOf(plan, 'strip'),
    up = uprightAt(plan),
    o = BATTERY_OUTLETS[1] ?? { x: 0, y: 0 },
    from = plug('c14', [o.x, y + o.y, rear], { tone: TONES.a }),
    lead = (at: V3, way: FeedShape['way']): leadTypes.Lead =>
      feed({ name: 'strip a', plug: from, far: plug('none', at), moves: 'battery', way });
  if (flat) {
    const at: V3 = [-FLAT_CORD.x, seatOf(flat) + FLAT_CORD.y, FLAT.z - 9];
    return [
      lead(at, ([x, h, z]) => [
        [x, h, z - 26.4],
        [at[0], at[1], z - 26.4],
      ]),
    ];
  } else if (up) {
    const { a: x } = UPRIGHT.x,
      foot: V3 = [x, up.y, UPRIGHT.z + UPRIGHT.d / 2],
      side = -196;
    return [
      lead(foot, ([, h, z]) => [
        [side, h, z - 9],
        sag([side, h, z], [side, 40, 24], 14),
        [side, 34, -30],
        [x, 24, -34],
        [x, 22, foot[2]],
      ]),
    ];
  }
  return [];
}

/** The switch's own: out to the west behind it and to the rear; then down behind the east post to the 1 unit strip, or as the servers' to strip A. */
function switchLead(plan: layoutTypes.GearPlan, foot: number): leadTypes.Lead[] {
  const flat = oneOf(plan, 'strip'),
    up = uprightAt(plan),
    y = foot + SWITCH_IN.y,
    near = plug('c13', [SWITCH_IN.x, y, plan.rack.rail - SWITCH_D]);
  if (flat) {
    const far = plug('c14', flatOutlet(seatOf(flat), 0), { tone: TONES.a }),
      low = seatOf(flat) + 5,
      x = 236,
      { z } = COLUMN;
    // (its plug stands on its head: the lead leaves to the east, inside the posts)
    return [
      feed({
        name: 'switch power',
        plug: { ...near, up: DOWN },
        far,
        moves: 'switch',
        way: ([, h, w]) => [
          [x + 2, h, w],
          sag([x, h, w], [x, h - 8, z], 7),
          [x, h - 8, z],
          [x, low, z],
          [far.at[0], low, z],
          [far.at[0], far.at[1], far.at[2] - 53],
        ],
      }),
    ];
  } else if (up) {
    const free = outletsUp(up.len).map((v) => up.y + v),
      yo = free.toSorted((a, b) => Math.abs(a - y + 60) - Math.abs(b - y + 60))[0] ?? up.y,
      far = plug('c14', [UPRIGHT.x.a, yo, UPRIGHT.z], { tone: TONES.a }),
      x = -184,
      z = UPRIGHT.z - 78;
    return [
      feed({
        name: 'switch power',
        plug: near,
        far,
        moves: 'switch',
        way: ([, h, w]) => [[x, h, w], ...toRear(h - 6, w - 60), [x, h - 8, z], [UPRIGHT.x.a, yo, z]],
      }),
    ];
  }
  return [];
}

/** Strip B's own lead: from its foot to the floor, and along it to its circuit's socket. */
function ownLead(b: layoutTypes.WallPoint, y: number): leadTypes.Lead {
  const wall = wallPlug(b),
    r = POWER_R + 0.6,
    foot: V3 = [UPRIGHT.x.b, y, UPRIGHT.z + UPRIGHT.d / 2],
    way: bendsTypes.Corner[] = [
      foot,
      [foot[0], FLOOR + 1, foot[2]],
      [foot[0] + 20, FLOOR + 1, -110],
      ...toWall(wall),
      exitOf(wall),
    ],
    plugs: [leadTypes.PlugAt, leadTypes.PlugAt] = [plug('none', foot), wall];
  return { name: 'strip b', r, tone: TONES.cord, bend: bendOf({ r }), moves: null, shape: () => ({ way, plugs }) };
}

/** Without a battery supply strip A is on circuit A itself: from its cord to the floor behind the rack, and along it to the wall. */
function plainLead(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const wall = wallPlug(plan.ways.a),
    flat = oneOf(plan, 'strip'),
    up = uprightAt(plan),
    r = POWER_R + 0.6;
  let way: bendsTypes.Corner[] = [];
  if (flat) {
    // (out to the side of the post, and down beside it)
    const y = seatOf(flat) + FLAT_CORD.y,
      x = -262,
      z = 48;
    way = [
      [-FLAT_CORD.x, y, FLAT.z - 9],
      [-FLAT_CORD.x - 6, y, z],
      [x, y - 14, z],
      [x, FLOOR + 1, z],
    ];
  } else if (up) {
    const { a: x } = UPRIGHT.x,
      z = UPRIGHT.z + UPRIGHT.d / 2;
    way = [
      [x, up.y, z],
      [x, FLOOR + 1, z],
      [x + 20, FLOOR + 1, -110],
    ];
  }
  const [from] = way;
  if (!from) {
    return [];
  }
  const plugs: [leadTypes.PlugAt, leadTypes.PlugAt] = [plug('none', [from[0], from[1], from[2]]), wall],
    whole = [...way, ...toWall(wall), exitOf(wall)];
  return [
    {
      name: 'strip a',
      r,
      tone: TONES.cord,
      bend: bendOf({ r }),
      moves: null,
      shape: () => ({ way: whole, plugs }),
    },
  ];
}

/** The power leads that are no server's: the battery supply's from the wall and to the strip, the switch's, strip B's to its own circuit. */
export function feedLeads(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const battery = oneOf(plan, 'battery'),
    sw = oneOf(plan, 'switch'),
    up = uprightAt(plan),
    rear = plan.rack.rail - BATTERY_D;
  return [
    ...(battery ? [batteryIn(plan, seatOf(battery), rear), ...stripA(plan, seatOf(battery), rear)] : plainLead(plan)),
    ...(sw ? switchLead(plan, seatOf(sw)) : []),
    ...(up && plan.ways.b ? [ownLead(plan.ways.b, up.y)] : []),
  ];
}
