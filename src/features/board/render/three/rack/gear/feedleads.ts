// The power leads of a rack that are no server's (docs/render/rack.md "The gear"). Pure, in mm, in the rack's frame.
import { BATTERY_INLET, BATTERY_OUTLETS } from './batteryshell';
import { BACK, DOWN, UP, WEST, exitOf, pulled } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf, uprightAt } from './layout';
import type * as layoutTypes from './layout';
import { POWER_R, TONES, flatOutlet } from './rearleads';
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
  way: V3[];
}
const feed = ({ name, plug, far, moves, way }: FeedShape): leadTypes.Lead => ({
  name,
  r: POWER_R,
  tone: TONES.cord,
  bend: 16,
  moves,
  shape: (pose) => {
    const now = pulled(plug, pose[moves]);
    return { way: [exitOf(now), ...way, exitOf(far)], plugs: [now, far] };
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

/** Along the floor from `z` to under a wall socket, then up into it. */
function toWall(wall: leadTypes.PlugAt, z: number): V3[] {
  const e = exitOf(wall),
    [x, y, w] = e;
  return [[x, 5, z], [x, 5, w + 34], [x, y - 30, w + 30], [x, y, w + 26], e];
}

/** The battery supply's two leads: the angled plug's down to the floor and along it to the wall; and from an outlet to the strip that it feeds. */
function batteryLeads(plan: layoutTypes.GearPlan, y: number, rear: number): leadTypes.Lead[] {
  const wall = wallPlug(plan.ways.a),
    // (it lies on its side: the lead leaves downward)
    inlet = plug('c13', [BATTERY_INLET.x, y + BATTERY_INLET.y, rear], { up: WEST }),
    along = rear > 200 ? -60 : -12,
    { x } = BATTERY_INLET,
    way: V3[] = [[x, 5, rear - 12], [x, 5, along], ...toWall(wall, along).slice(0, -1)],
    flat = oneOf(plan, 'strip'),
    up = uprightAt(plan),
    leads = [feed({ name: 'battery in', plug: inlet, far: wall, moves: 'battery', way })],
    from = (k: number): leadTypes.PlugAt => {
      const o = BATTERY_OUTLETS[k] ?? { x: 0, y: 0 };
      return plug('c14', [o.x, y + o.y, rear], { tone: TONES.a });
    };
  if (flat) {
    const p = from(0),
      at: V3 = [-FLAT_CORD.x, seatOf(flat) + FLAT_CORD.y, FLAT.z - 9],
      e = exitOf(p);
    leads.push(
      feed({
        name: 'strip a',
        plug: p,
        far: plug('none', at),
        moves: 'battery',
        way: [
          [e[0], e[1], 10],
          [at[0], at[1], 16],
        ],
      }),
    );
  } else if (up) {
    const p = from(0),
      e = exitOf(p),
      foot: V3 = [UPRIGHT.x.a, up.y, UPRIGHT.z + UPRIGHT.d / 2],
      inner: V3[] = [
        [e[0], e[1], e[2] - 24],
        [-212, e[1], e[2] - 30],
        [-212, 34, -18],
        [foot[0], 26, -14],
        [foot[0], 26, foot[2]],
      ];
    leads.push(feed({ name: 'strip a', plug: p, far: plug('none', foot), moves: 'battery', way: inner }));
  }
  return leads;
}

/** The switch's own: down the east side to the 1 unit strip (its plug stands on its head), or along its rear and round the west post to strip A. */
function switchLead(plan: layoutTypes.GearPlan, foot: number): leadTypes.Lead[] {
  const flat = oneOf(plan, 'strip'),
    up = uprightAt(plan),
    y = foot + SWITCH_IN.y,
    z = plan.rack.rail - SWITCH_D - 12,
    near = plug('c13', [SWITCH_IN.x, y, plan.rack.rail - SWITCH_D]);
  if (flat) {
    const far = plug('c14', flatOutlet(seatOf(flat), 0), { tone: TONES.a }),
      low = seatOf(flat) + 7;
    const way: V3[] = [
      [214, y, z],
      [214, y, -10],
      [233, y - 12, -10],
      [233, low, -10],
      [far.at[0], low, -12],
      [far.at[0], far.at[1], -12],
    ];
    return [feed({ name: 'switch power', plug: { ...near, up: DOWN }, far, moves: 'switch', way })];
  } else if (up) {
    const free = outletsUp(up.len).map((v) => up.y + v),
      yo = free.toSorted((a, b) => Math.abs(a - y + 60) - Math.abs(b - y + 60))[0] ?? up.y,
      far = plug('c14', [UPRIGHT.x.a, yo, UPRIGHT.z], { tone: TONES.a });
    const way: V3[] = [
      [-207, y, z],
      // (it hangs a little between the switch and the rear post)
      [-207, y - 9, z * 0.72],
      [-207, y - 11, z * 0.38],
      [-207, y - 2, -48],
      [UPRIGHT.x.a + 22, y - 4, UPRIGHT.z - 54],
      [UPRIGHT.x.a, y - 14, UPRIGHT.z - 62],
      [UPRIGHT.x.a, yo, UPRIGHT.z - 74],
    ];
    return [feed({ name: 'switch power', plug: near, far, moves: 'switch', way })];
  }
  return [];
}

/** Strip B's own lead: from its foot along the floor to its circuit's socket. */
function ownLead(b: layoutTypes.WallPoint, y: number): leadTypes.Lead {
  const wall = wallPlug(b),
    foot: V3 = [UPRIGHT.x.b, y, UPRIGHT.z + UPRIGHT.d / 2],
    way: V3[] = [foot, [foot[0], 24, foot[2]], [foot[0], 5, foot[2] - 40], [foot[0], 5, -82], ...toWall(wall, -82)],
    plugs: [leadTypes.PlugAt, leadTypes.PlugAt] = [plug('none', foot), wall];
  return { name: 'strip b', r: POWER_R + 0.6, tone: TONES.cord, bend: 22, moves: null, shape: () => ({ way, plugs }) };
}

/** Without a battery supply strip A is on circuit A itself: from its cord along the floor to the wall. */
function plainLead(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const wall = wallPlug(plan.ways.a),
    flat = oneOf(plan, 'strip'),
    up = uprightAt(plan),
    // (the half rack's goes out between its posts, and down outside them)
    z = up ? -60 : 48;
  let from: V3 | null = null,
    way: V3[] = [];
  if (flat) {
    const y = seatOf(flat) + FLAT_CORD.y;
    from = [-FLAT_CORD.x, y, FLAT.z - 9];
    way = [
      [-262, y, z],
      [-262, 5, z],
    ];
  } else if (up) {
    from = [UPRIGHT.x.a, up.y, UPRIGHT.z + UPRIGHT.d / 2];
    way = [
      [from[0], 24, from[2]],
      [from[0], 5, from[2] - 40],
      [from[0], 5, z],
    ];
  }
  if (!from) {
    return [];
  }
  const plugs: [leadTypes.PlugAt, leadTypes.PlugAt] = [plug('none', from), wall],
    whole: V3[] = [from, ...way, ...toWall(wall, z)];
  return [
    {
      name: 'strip a',
      r: POWER_R + 0.6,
      tone: TONES.cord,
      bend: 16,
      moves: null,
      shape: () => ({ way: whole, plugs }),
    },
  ];
}

/** The power leads that are no server's: the battery supply's from the wall and to the strip, the switch's, strip B's to its own circuit. */
export function feedLeads(plan: layoutTypes.GearPlan): leadTypes.Lead[] {
  const battery = oneOf(plan, 'battery'),
    sw = oneOf(plan, 'switch'),
    up = uprightAt(plan);
  return [
    ...(battery ? batteryLeads(plan, seatOf(battery), plan.rack.rail - BATTERY_D) : plainLead(plan)),
    ...(sw ? switchLead(plan, seatOf(sw)) : []),
    ...(up && plan.ways.b ? [ownLead(plan.ways.b, up.y)] : []),
  ];
}
