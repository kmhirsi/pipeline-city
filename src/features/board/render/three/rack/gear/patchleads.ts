// The short patch leads at the front of a rack (docs/render/rack.md "The gear"): from the panel's jacks down to the switch's ports. Pure, in mm, in the rack's
// frame.
import { EARS, UNIT } from '../plan';
import { DOWN, FRONT, UP, exitOf, pulled } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf, serversOf } from './layout';
import type * as layoutTypes from './layout';
import { DATA_R, TONES } from './rearleads';
import { portAt } from './switchface';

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
    list: Patch[] = serversOf(plan).flatMap((_, j) =>
      [0, 1, 2].map((a) => ({
        jack: panel.first + j * 3 + a,
        port: j * 3 + a,
        tone: a === 2 ? TONES.management : TONES.lan,
      })),
    );
  if (!plan.ways.b) {
    list.push({ jack: UPLINK.jack, port: UPLINK.cage, tone: TONES.house });
  }
  return [0, 1].flatMap((row) => {
    const mine = list.filter((l) => l.port % 2 === row),
      lanes = lanesOf(mine.map((l) => ({ from: panel.jackX(l.jack), to: portAt(l.port).x })));
    return mine.map((l, n) => patchLead(l, { lane: lanes[n] ?? 0, foot, rail, panel, row }));
  });
}

interface PatchAt {
  lane: number;
  foot: number;
  rail: number;
  panel: PanelAt;
  row: number;
}
function patchLead({ jack, port, tone }: Patch, { lane, foot, rail, panel, row }: PatchAt): leadTypes.Lead {
  const x0 = panel.jackX(jack),
    p = portAt(port),
    y0 = panel.foot + panel.jackY,
    plane = rail + EARS.t + 34 + row * 8 + (port >= 24 ? 14 : 0),
    // (with a cable bar between the two, the lanes run through its rings)
    bar = panel.foot - foot > 1.5 * UNIT,
    top = foot + (bar ? 1.9 * UNIT : UNIT + 6),
    from: leadTypes.PlugAt = { kind: 'rj45', tone, at: [x0, y0, rail + EARS.t + 1.2], out: FRONT, up: UP },
    to: leadTypes.PlugAt = {
      kind: 'rj45',
      tone,
      at: [p.x, foot + p.y, rail + p.z + (port >= 24 ? COPPER_OUT : 0)],
      out: FRONT,
      up: p.up && port < 24 ? DOWN : UP,
    };
  return {
    name: `patch ${jack + 1}`,
    r: DATA_R,
    tone,
    bend: 9,
    moves: 'switch',
    shape: ({ switch: u }) => {
      // (pulled, a lead is held up over the panel: the switch comes out under it)
      const lift = Math.max(0, u * 2 - 1),
        out = pulled(to, Math.min(1, u * 2), { far: 40, drop: 0 }),
        end: leadTypes.PlugAt = {
          ...out,
          at: [out.at[0], out.at[1] + (foot + UNIT + 26 - out.at[1]) * lift * lift * (3 - 2 * lift), out.at[2]],
        },
        last = exitOf(end),
        y = Math.max(top - lane * 6.4, last[1] - 8),
        z = Math.max(plane, last[2] + 10);
      return {
        way: [exitOf(from), [x0, y0, plane], [x0, y, plane], [p.x, y, z], [p.x, last[1], z], last],
        plugs: [from, end],
      };
    },
  };
}
