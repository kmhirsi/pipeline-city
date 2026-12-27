// The lead that joins a rack to the network of the home (docs/render/rack.md "The gear"). Pure, in mm, in the rack's frame.
import { UNIT } from '../plan';
import { bendOf, sag } from './bends';
import type * as bendsTypes from './bends';
import { BACK, EAST, FRONT, UP, exitOf, pulled } from './lead';
import type * as leadTypes from './lead';
import { oneOf, seatOf } from './layout';
import type * as layoutTypes from './layout';
import { sideX } from './panelleads';
import { UPLINK } from './patchleads';
import type * as patchTypes from './patchleads';
import { TONES } from './rearlanes';
import { portAt } from './switchface';

type V3 = layoutTypes.V3;
/** The radius of the house's cable and of the fibre lead (mm). */
const HOUSE_R = 2.75,
  FIBRE_R = 1.6;
/** The house's cable at the back of the panel: over the servers' rows, and down to the jacks' blocks at its own. */
const BLOCK = { y: 20, over: 34, z: -45.5, lane: -90, rear: -16.6 } as const;

/** The half rack's: the house's cable from the back of the panel, west past the post and on to the socket of the network. */
function houseCable(plan: layoutTypes.GearPlan, panel: patchTypes.PanelAt): leadTypes.Lead {
  const { at, out, via, plugged = false } = plan.ways.data,
    { rail } = plan.rack,
    wall: leadTypes.PlugAt = { kind: plugged ? 'none' : 'rj45', tone: TONES.house, at, out, up: UP },
    end = exitOf(wall),
    y = panel.foot + BLOCK.over,
    x = panel.jackX(UPLINK.jack),
    side = sideX(1),
    start: V3 = [x, panel.foot + BLOCK.y, rail + BLOCK.z],
    way: bendsTypes.Corner[] = [
      start,
      [x, start[1], start[2] - 8],
      [x, y, rail + BLOCK.lane],
      [side, y, rail + BLOCK.lane],
      [side, y, BLOCK.rear],
      ...(via ?? [
        [at[0], y, 10],
        [at[0], end[1], 60],
      ]),
      end,
    ],
    none: leadTypes.PlugAt = { kind: 'none', tone: TONES.house, at: start, out: BACK, up: UP };
  return {
    name: 'uplink',
    r: HOUSE_R,
    tone: TONES.house,
    bend: bendOf({ r: HOUSE_R }),
    moves: null,
    shape: () => ({ way, plugs: [none, wall] }),
  };
}

/** The full rack's: a fibre from a cage of the switch in a wide curve up to the free unit over the panel, back through it, hanging a little, and up in the duct beside the rear post. */
function fibre(plan: layoutTypes.GearPlan, y: number, over: number): leadTypes.Lead {
  const { at, out } = plan.ways.data,
    { rail } = plan.rack,
    p = portAt(UPLINK.cage),
    x = 212,
    plug: leadTypes.PlugAt = { kind: 'optic', tone: 0, at: [p.x, y + p.y, rail + p.z], out: FRONT, up: UP },
    duct: leadTypes.PlugAt = { kind: 'none', tone: 0, at, out, up: EAST },
    front: bendsTypes.Corner = [x, over, rail + 84],
    rear: bendsTypes.Corner = [x, over, at[2] + 70],
    lead = { r: FIBRE_R, fibre: true };
  return {
    ...lead,
    name: 'uplink',
    tone: 0x3b_e3_ff,
    bend: bendOf(lead),
    moves: 'switch',
    shape: ({ switch: u }) => {
      const now = pulled(plug, u, { far: 40, drop: -UNIT }),
        e = exitOf(now);
      return {
        way: [
          e,
          [e[0], e[1], e[2] + 9],
          [e[0] + 9, e[1] - 6 * (1 - u), e[2] + 50],
          front,
          sag(front, rear, 9),
          rear,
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
