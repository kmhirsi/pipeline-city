// The short patch leads at the front of a rack (docs/render/rack.md "The gear"): from the panel's jacks down to the switch's ports, each a loose loop that comes out,
// bows down under its own weight and goes back in. Pure, in mm, in the rack's frame.
import { EARS, UNIT } from '../plan';
import { bendOf, plus } from './bends';
import type * as bendsTypes from './bends';
import { DOWN, FRONT, UP, exitOf } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf, serversOf } from './layout';
import type * as layoutTypes from './layout';
import { jackOf } from './rearleads';
import { DATA_R, TONES } from './rearlanes';
import { RINGS } from './plates';
import { COPPER_PORTS, portAt } from './switchface';

type V3 = layoutTypes.V3;

/** The copper module's face off its cage, and an RJ45 plug off its mouth with its boot (mm). */
const COPPER_OUT = 18,
  PLUG = 23;
/** The network's cage on the switch, and the panel's jack that the house's cable ends in (the half rack). */
export const UPLINK = { cage: 24, jack: 17 } as const;

/** Where the panel's jack `k` is across (mm), and the height of the jacks over its foot: `patchpanel.ts`. */
export interface PanelAt {
  foot: number;
  jackX: (k: number) => number;
  jackY: number;
  /** The first jack that a server's lead ends in. */
  first: number;
}

interface Patch {
  jack: number;
  port: number;
  tone: number;
}
/** The way through a ring of the cable bar, and where the lead's end lies while the switch is out: across, and in the front or the rear one of two rows. */
interface Ring {
  at: V3;
  aside: { x: number; z: number };
}
interface PatchAt {
  foot: number;
  rail: number;
  panel: PanelAt;
  /** With a cable bar between the panel and the switch. */
  bar: boolean;
  ring: Ring | null;
}

const soft = (x: number): number => x * x * (3 - 2 * x);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A number from 0 to 1 that belongs to a lead: no two hang the same. */
const own = (k: number, what: number): number => {
  const x = Math.sin(k * 127.1 + what * 311.7) * 43_758.545;
  return x - Math.floor(x);
};

/** The ring that each lead goes through on its way across, one over the other in the order of their jacks; none for a lead that stays between two rings. */
function ringsOf(list: readonly Patch[], { foot, rail, panel }: PatchAt): (Ring | null)[] {
  const through = list.map(({ jack, port }) => {
      const [a, b] = [panel.jackX(jack), portAt(port).x];
      return RINGS.find((x) => (a - x) * (b - x) < 0);
    }),
    y = foot + 1.5 * UNIT;
  return list.map(({ port }, i) => {
    const x = through[i];
    if (x === undefined) {
      return null;
    }
    const mine = through.flatMap((o, k) => (o === x ? [k] : [])),
      n = mine.indexOf(i),
      step = Math.min(6, 26 / Math.max(1, mine.length - 1));
    return {
      at: [x, y + ((mine.length - 1) / 2 - n) * step, rail + (port % 2 === 0 ? 47 : 51.5)],
      aside: { x: x - 38 - 10 * (mine.length - 1 - n), z: n % 2 },
    };
  });
}

/** The patch leads of a rack: each server's three, and the half rack's one to the network's cage. */
export function patchLeads(plan: layoutTypes.GearPlan, panel: PanelAt): leadTypes.Lead[] {
  const sw = oneOf(plan, 'switch');
  if (!sw) {
    return [];
  }
  const foot = seatOf(sw),
    place: PatchAt = { foot, rail: plan.rack.rail, panel, bar: panel.foot - foot > 1.5 * UNIT, ring: null },
    list: Patch[] = serversOf(plan).flatMap((_, j) =>
      [2, 1, 0].map((a) => ({
        jack: panel.first + jackOf(j, a),
        port: jackOf(j, a),
        tone: a === 2 ? TONES.management : TONES.lan,
      })),
    );
  if (!plan.ways.b) {
    list.push({ jack: UPLINK.jack, port: UPLINK.cage, tone: TONES.house });
  }
  const rings = place.bar ? ringsOf(list, place) : [];
  return list.map((l, i) => patchLead(l, { ...place, ring: rings[i] ?? null }));
}

/** The two plugs of a patch lead in their sockets. */
function endsOf({ jack, port, tone }: Patch, { foot, rail, panel }: PatchAt): Record<'from' | 'to', leadTypes.PlugAt> {
  const p = portAt(port),
    module = port >= COPPER_PORTS;
  return {
    from: {
      kind: 'rj45',
      tone,
      at: [panel.jackX(jack), panel.foot + panel.jackY, rail + EARS.t + 1.2],
      out: FRONT,
      up: UP,
    },
    to: {
      kind: 'rj45',
      tone,
      at: [p.x, foot + p.y, rail + p.z + (module ? COPPER_OUT : 0)],
      out: FRONT,
      up: p.up && !module ? DOWN : UP,
    },
  };
}

/** How a lead hangs: how far its loop comes out of the front, how far it dips under its port, how much longer than its loop it is. */
interface Hang {
  deep: number;
  dip: number;
}
/** The lower row's loops hang outside the upper row's, so they pass one another. */
function hangOf({ jack, port }: Patch): Hang {
  const { up } = portAt(port),
    module = port >= COPPER_PORTS;
  return {
    deep: (up ? 32 : 41) + own(jack, 1) * 4,
    dip: (up ? 5 + own(jack, 2) * 3 : 4 + own(jack, 2) * 2) + (module ? 4.5 : 0),
  };
}

/** The pose of a pulled lead: how far its plug is out of the port, how far it has turned over after that (0 to 1), and the way out of the plug then. */
interface Pulled {
  off: number;
  over: number;
  out: V3;
}
/** Pulled by `u` (0 to 1): straight out first; then the plug turns over, until it points to the front. */
function pullOf(u: number): Pulled {
  const over = soft(Math.max(0, u * 2 - 1)),
    turn = Math.PI * over;
  return { off: 18 * soft(Math.min(1, u * 2)), over, out: [0, Math.sin(turn), Math.cos(turn)] };
}

/** What a lead's shape is made of: where it leaves the two plugs in their sockets, how it hangs, the pose. */
interface Loop {
  start: V3;
  rest: V3;
  hang: Hang;
  pull: Pulled;
}
/** The corners of a lead between its two ends, and its end at the pulled plug. */
interface Shape {
  corners: bendsTypes.Corner[];
  end: V3;
}
/** As wide an arc as a loop has room for. */
const WIDE = 70;
/** A wide corner, `y` over a point. */
const wideAt = (p: V3, y: number): bendsTypes.Corner => [p[0], p[1] + y, p[2], WIDE];

/** A loop that hangs free. It keeps its length: as the plug turns over the loop opens as a hose does, and lies out to the front over the switch, which comes out under it. */
function freeLoop({ start, rest, hang: { deep, dip }, pull: { off, over, out } }: Loop): Shape {
  const drop = start[1] - rest[1] + dip,
    // (half a round at rest, with a straight piece at each end)
    length = (Math.PI * drop) / 2,
    turn = Math.max(1e-3, Math.PI * (1 - over)),
    r = length / turn,
    leg = r * Math.tan(turn / 4),
    near = Math.max(deep, rest[2] - start[2] + 34) - drop / 2 + off,
    far = start[2] + near + drop / 2 - (rest[2] + off) - drop / 2,
    tail = mix(far, 6, over),
    neck = plus(start, FRONT, near + r * Math.sin(turn)),
    hose = plus(neck, UP, -r * (1 - Math.cos(turn))),
    // (at rest it is the way to its port, and it comes from there to the front of its jack)
    end = plus(plus(hose, out, -tail), [(rest[0] - start[0]) * (1 - over), dip * (1 - over), 0]);
  return {
    end,
    corners: [
      [start[0], start[1] - 1, start[2] + near + leg, WIDE],
      wideAt(plus(end, out, tail + leg), -dip * (1 - over)),
      plus(end, out, 7),
    ],
  };
}

/** A lead through a ring of the cable bar stays in it: its corner after the ring goes aside over the switch, and the plug turns over about it. */
function ringLoop({ start, rest, hang, pull: { off, over, out } }: Loop, ring: Ring, top: number): Shape {
  // (its corner before the port is nearer than a free loop's: the ring holds the lead back)
  const deep = hang.deep + 0.5,
    away: V3 = [ring.aside.x, top + 13, ring.at[2]],
    early = soft(Math.min(1, over * 1.6)),
    turn: V3 = [
      mix(rest[0], away[0], early),
      mix(rest[1], away[1], early),
      mix(rest[2] + off * 0.8 + deep, away[2], early),
    ],
    end = plus(turn, out, -mix(deep - off * 0.2, 34 + ring.aside.z * 26, over));
  return {
    end,
    corners: [
      [start[0], start[1] - 1, start[2] + 25, 24],
      [...ring.at, 40],
      wideAt(turn, early - 1),
      plus(end, out, 6),
    ],
  };
}

/** One lead: out of the jack, down in its loop, through its ring if it has one, and into the port. */
function patchLead(patch: Patch, place: PatchAt): leadTypes.Lead {
  const { from, to } = endsOf(patch, place),
    hang = hangOf(patch),
    [start, rest] = [exitOf(from), exitOf(to)],
    { ring, foot } = place,
    [, sign] = to.up;
  return {
    name: `patch ${patch.jack + 1}`,
    r: DATA_R,
    tone: patch.tone,
    bend: bendOf({ r: DATA_R }),
    moves: 'switch',
    shape: ({ switch: u }) => {
      const pull = pullOf(u),
        loop = { start, rest, hang, pull },
        { corners, end } = ring ? ringLoop(loop, ring, foot + UNIT) : freeLoop(loop),
        { out } = pull,
        plug: leadTypes.PlugAt = { ...to, at: plus(end, out, -PLUG), out, up: [0, out[2] * sign, -out[1] * sign] };
      return { way: [start, ...corners, end], plugs: [from, plug] };
    },
  };
}
