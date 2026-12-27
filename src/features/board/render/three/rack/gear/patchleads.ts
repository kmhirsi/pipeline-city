// The short patch leads at the front of a rack (docs/render/rack.md "The gear"): from the panel's jacks down to the switch's ports. Pure, in mm, in the rack's
// frame.
import { EARS, UNIT } from '../plan';
import { DOWN, FRONT, UP, exitOf, pulled } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf, serversOf } from './layout';
import type * as layoutTypes from './layout';
import { DATA_R, TONES, WIRED } from './rearleads';
import { COPPER_PORTS, portAt } from './switchface';

/** The pitch of the lanes, one under the other (mm). */
const LANE = 6.4;
/** The copper module's face off its cage (mm). */
const COPPER_OUT = 18;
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

/** The heights of the leads' level runs: in one plane, a lead that goes east is under the next one, a lead that goes west under the one before, so none cross. */
export function lanesOf(runs: readonly { from: number; to: number }[]): number[] {
  const lane = runs.map(() => 0),
    meet = (a: number, b: number): boolean => {
      const [p, q] = [runs[a], runs[b]];
      return Boolean(
        p &&
        q &&
        Math.min(p.from, p.to) < Math.max(q.from, q.to) + 6 &&
        Math.min(q.from, q.to) < Math.max(p.from, p.to) + 6,
      );
    };
  const place = (order: readonly number[], goes: (r: { from: number; to: number }) => boolean): void => {
    for (const [n, k] of order.entries()) {
      const r = runs[k];
      if (r && goes(r)) {
        const under = order.slice(0, n).filter((m) => meet(k, m));
        lane[k] = under.length > 0 ? Math.max(...under.map((m) => lane[m] ?? 0)) + 1 : 0;
      }
    }
  };
  const up = runs.map((_, k) => k);
  place(up.toReversed(), (r) => r.to >= r.from);
  place(up, (r) => r.to < r.from);
  return lane;
}

type V3 = layoutTypes.V3;

interface Patch {
  jack: number;
  port: number;
  tone: number;
}
/** The patch leads: down out of the panel, along in a lane, down and into the switch. The upper row's are in one plane, the lower row's in the next one out. */
export function patchLeads(plan: layoutTypes.GearPlan, panel: PanelAt): leadTypes.Lead[] {
  const sw = oneOf(plan, 'switch');
  if (!sw) {
    return [];
  }
  const foot = seatOf(sw),
    { rail } = plan.rack,
    list: Patch[] = serversOf(plan)
      .slice(0, WIRED)
      .flatMap((_, j) =>
        [0, 1, 2].map((a) => ({
          jack: panel.first + j * 3 + a,
          port: j * 3 + a,
          tone: a === 2 ? TONES.management : TONES.lan,
        })),
      );
  if (!plan.ways.b) {
    list.push({ jack: UPLINK.jack, port: UPLINK.cage, tone: TONES.house });
  }
  const rows = [0, 1].map((row) => {
      const mine = list.filter((l) => l.port % 2 === row);
      return { row, mine, lanes: lanesOf(mine.map((l) => ({ from: panel.jackX(l.jack), to: portAt(l.port).x }))) };
    }),
    deep = Math.max(...rows.flatMap((r) => r.lanes));
  return rows.flatMap(({ row, mine, lanes }) =>
    mine.map((l, n) => patchLead(l, { lane: lanes[n] ?? 0, deep, foot, rail, panel, row })),
  );
}

interface PatchAt {
  /** Its lane, and the lowest of all. */
  lane: number;
  deep: number;
  foot: number;
  rail: number;
  panel: PanelAt;
  row: number;
}
const soft = (x: number): number => x * x * (3 - 2 * x);

/** The two plugs of a patch lead in their sockets, and the port. */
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

/**
 * One lead. Pulled, it is held up over the switch, which comes out under it: its lanes go up as far as they must, and so do its ends, the lower row's half a port to
 * the side, so that no end is behind another.
 */
function patchLead(patch: Patch, place: PatchAt): leadTypes.Lead {
  const { from, to } = endsOf(patch, place),
    { lane, deep, foot, rail, panel, row } = place,
    [x0, y0] = from.at,
    { up } = portAt(patch.port),
    plane = rail + EARS.t + 34 + row * 8 + (patch.port >= COPPER_PORTS ? 14 : 0),
    // (with a cable bar between the two, the lanes run through its rings)
    bar = panel.foot - foot > 1.5 * UNIT,
    top = foot + (bar ? 1.9 * UNIT : UNIT + 6),
    clear = foot + UNIT + 10,
    lanesUp = Math.max(0, clear - top + deep * LANE),
    endUp = clear + (up ? 22 : 4) - to.at[1];
  return {
    name: `patch ${patch.jack + 1}`,
    r: DATA_R,
    tone: patch.tone,
    bend: 9,
    moves: 'switch',
    shape: ({ switch: u }) => {
      const lift = soft(Math.max(0, u * 2 - 1)),
        { at, ...plug } = pulled(to, Math.min(1, u * 2), { far: 40, drop: 0 }),
        x = at[0] + (up ? 0 : 7 * soft(Math.min(1, u * 2))),
        end: leadTypes.PlugAt = { ...plug, at: [x, at[1] + endUp * lift, at[2]] },
        last = exitOf(end),
        high = top + lanesUp * lift,
        y = high - lane * LANE,
        z = Math.max(plane, last[2] + 10 + row * 8),
        // (the upper row's leads go out to their plugs under the lanes of the lower row's)
        under = up ? high - (deep + 1) * LANE : y,
        round: V3[] = [plane, z].map((w) => [x, under, w]);
      return {
        way: [
          exitOf(from),
          [x0, y0, plane],
          [x0, y, plane],
          [x, y, plane],
          ...(z > plane + 1 ? round : []),
          [x, last[1], z],
          last,
        ],
        plugs: [from, end],
      };
    },
  };
}
