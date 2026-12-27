// The lead that joins a rack to the network of the home (docs/render/rack.md "The gear"). Pure, in mm, in the rack's frame.
import { UNIT } from '../plan';
import { BACK, EAST, FRONT, UP, exitOf, pulled } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf, serversOf } from './layout';
import type * as layoutTypes from './layout';
import { UPLINK } from './patchleads';
import type * as patchTypes from './patchleads';
import { DATA_R, TONES, alongPanel, rowZ } from './rearleads';
import { portAt } from './switchface';

type V3 = layoutTypes.V3;
/** The radius of the fibre lead (mm). */
const FIBRE_R = 1.6;

/** The half rack's: the house's cable from the back of the panel, west past the post and on to the socket of the network. */
function houseCable(plan: layoutTypes.GearPlan, panel: patchTypes.PanelAt): leadTypes.Lead {
  const { at, out, via, plugged = false } = plan.ways.data,
    { rail } = plan.rack,
    j = serversOf(plan).length,
    wall: leadTypes.PlugAt = { kind: plugged ? 'none' : 'rj45', tone: TONES.house, at, out, up: UP },
    end = exitOf(wall),
    back = alongPanel({ j, a: 1, x: panel.jackX(UPLINK.jack) }, { foot: panel.foot, rail }).toReversed(),
    last = back.at(-1) ?? at,
    way: V3[] = [
      ...back,
      ...(via ?? [
        [at[0] + 40, last[1], rowZ(j)],
        [at[0], last[1] - 40, 24],
        [at[0], end[1], 34],
      ]),
      end,
    ],
    none: leadTypes.PlugAt = { kind: 'none', tone: TONES.house, at: back[0] ?? at, out: BACK, up: UP };
  return {
    name: 'uplink',
    r: DATA_R,
    tone: TONES.house,
    bend: 14,
    moves: null,
    shape: () => ({ way, plugs: [none, wall] }),
  };
}

/** The full rack's: a fibre from a cage of the switch along the bar, up to the free unit over the panel, back through it and up in the duct beside the rear post. */
function fibre(plan: layoutTypes.GearPlan, y: number, over: number): leadTypes.Lead {
  const { at, out } = plan.ways.data,
    { rail } = plan.rack,
    p = portAt(UPLINK.cage),
    x = 214,
    z = rail + 34,
    plug: leadTypes.PlugAt = { kind: 'optic', tone: 0, at: [p.x, y + p.y, rail + p.z], out: FRONT, up: UP },
    duct: leadTypes.PlugAt = { kind: 'none', tone: 0, at, out, up: EAST };
  return {
    name: 'uplink',
    r: FIBRE_R,
    tone: 0x3b_e3_ff,
    bend: 24,
    moves: 'switch',
    shape: ({ switch: u }) => {
      const now = pulled(plug, u, { far: 40, drop: -UNIT }),
        e = exitOf(now);
      return {
        way: [
          e,
          [p.x + 8, e[1], e[2] + 16],
          [p.x + 26, y + 1.45 * UNIT, z + 12],
          [x, y + 1.45 * UNIT, z],
          [x, over, z],
          [x, over, at[2]],
          [at[0], over, at[2]],
          at,
        ],
        plugs: [now, duct],
      };
    },
  };
}

/** The uplink of the rack, if it has a switch. */
export function uplink(plan: layoutTypes.GearPlan, panel: patchTypes.PanelAt): leadTypes.Lead[] {
  const sw = oneOf(plan, 'switch');
  if (!sw) {
    return [];
  }
  return [plan.ways.b ? fibre(plan, seatOf(sw), panel.foot + 1.9 * UNIT) : houseCable(plan, panel)];
}
