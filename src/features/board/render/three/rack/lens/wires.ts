// The leads of a rack as an overlay lights them (docs/render/rack.md "The overlays"): the power goes to the servers and the data comes to them, each line in that way,
// with what the game says it carries. The PC's own lines draw them (`power/flows.ts`, `network/render/lens/flows.ts`). Pure: no Three.
import { speedLevel } from '@/features/network/render/lens/shape';
import type * as netTypes from '../../power/net';
import { levelIn } from '../runs';
import type { RackGear } from '../gear/gear';
import type * as layoutTypes from '../gear/layout';
import { UPLINK } from '../gear/patchleads';
import { switchDraw } from './words';
import type * as wordsTypes from './words';

/** A lead as it lies now: its name (`gear/leads.ts`), its middle line in the rack's frame and its radius (units). */
export interface Wire {
  name: string;
  pts: [number, number, number][];
  r: number;
}
/** What stands in a rack and the ways of its leads; `rev` is another one once a lead is laid again. */
export interface Wiring {
  plan: layoutTypes.GearPlan;
  rev: string;
  wires: () => Wire[];
}
/** The leads of a rack's gear as they lie now. */
export const wiringOf = (gear: Pick<RackGear, 'plan' | 'root' | 'cables'> | null): Wiring | null =>
  gear && { plan: gear.plan, rev: `${gear.root.id}.${gear.cables.rev}`, wires: () => gear.cables.wires() };
type Now = wordsTypes.RackNow;

/** Volts of the mains: a strip's display says amperes. */
const VOLTS = 230;
/** Half the width of a line, at the least, and how far it is lifted clear of its lead (units), as the PC's. */
const WIDTH = 24,
  CLEAR = 14;

/** What each lead of the power carries now (W), by its name. */
export function wattsOn(name: string, { servers, power }: Now): number {
  const cord = /^power (?<j>\d+)(?<k>[ab])$/u.exec(name)?.groups;
  if (cord) {
    return servers[Number(cord['j'])]?.state.supplies[cord['k'] === 'a' ? 0 : 1]?.watts ?? 0;
  }
  const { strips, battery } = power;
  switch (name) {
    case 'strip a': {
      return (strips?.a.amps ?? 0) * VOLTS;
    }
    case 'strip b': {
      return (strips?.b.amps ?? 0) * VOLTS;
    }
    case 'battery in': {
      return battery && battery.mode !== 'off' && battery.mode !== 'battery' ? battery.watts : 0;
    }
    default: {
      return switchDraw(power);
    }
  }
}

const POWER = /^(?:power|strip|battery|switch)/u;
/** The leads of the power as lines, in the way that it goes. Only the battery supply's own outlet lead is laid in that way: every other one is laid from what it feeds. */
export function powerLines(wires: readonly Wire[]): netTypes.PowerLine[] {
  const fed = wires.some((w) => w.name === 'battery in');
  return wires
    .filter((w) => POWER.test(w.name))
    .map(({ name, pts, r }) => ({
      id: name,
      cable: name,
      kind: 'cable',
      fade: 0,
      pts: name === 'strip a' && fed ? pts : pts.toReversed(),
      width: Math.max(WIDTH, 0.8 * r),
      lift: r + CLEAR,
      branch: false,
      tone: name === 'battery in' || name === 'strip b' || (name === 'strip a' && !fed) ? 'source' : 'use',
      watts: () => 0,
      state: () => 'on',
    }));
}
/** Each line's place on the power scale. */
export const powerLevels = (lines: readonly netTypes.PowerLine[], now: Now): number[] =>
  lines.map((l) => levelIn(wattsOn(l.id, now)));

/** A lead of the network, and whose it is: the server `j` and its jack (0 and 1: its two network jacks, 2: its controller's), or the way to the router (null). */
export interface NetWire {
  id: 'lan';
  pts: [number, number, number][];
  width: number;
  lift: number;
  of: { j: number; jack: number } | null;
}
/** The leads of the network as lines, in the way that data comes in. */
export function netLines(wires: readonly Wire[]): NetWire[] {
  const patches = wires.filter((w) => w.name.startsWith('patch')),
    house = `patch ${UPLINK.jack + 1}`,
    own = patches.filter((w) => w.name !== house);
  return wires.flatMap((w): NetWire[] => {
    const data = /^data (?<j>\d+)\.(?<a>\d)$/u.exec(w.name)?.groups,
      // (the panel's leads come in the order of the servers, the controller's first: `patchLeads`)
      k = own.indexOf(w),
      line = { id: 'lan' as const, width: Math.max(WIDTH, 0.8 * w.r), lift: w.r + CLEAR };
    if (data) {
      return [{ ...line, pts: w.pts.toReversed(), of: { j: Number(data['j']), jack: Number(data['a']) } }];
    } else if (k !== -1) {
      return [{ ...line, pts: w.pts.toReversed(), of: { j: Math.floor(k / 3), jack: 2 - (k % 3) } }];
    } else if (w.name === house) {
      return [{ ...line, pts: w.pts, of: null }];
    }
    return w.name === 'uplink' ? [{ ...line, pts: w.pts.toReversed(), of: null }] : [];
  });
}

/** How a line of the network lives: 0 nothing runs, 1 it is up, 2 it should be up and is not; and how hard data goes on it. */
export function netLives({ of }: Pick<NetWire, 'of'>, now: Now): { state: 0 | 1 | 2; pace: number } {
  const live = now.power.switch?.on === true,
    dark = { state: 0, pace: 0 } as const;
  if (of === null) {
    return now.uplink && live ? { state: 1, pace: now.uplink.used > 0 ? speedLevel(now.uplink.used) : 0 } : dark;
  }
  const s = now.servers[of.j],
    on = s?.state.power === 'on';
  if (!s || !live || s.state.power === 'off' || of.jack === 1) {
    return dark;
  } else if (of.jack === 2) {
    return { state: 1, pace: 0 };
  }
  if (s.offline && on) {
    return { state: 2, pace: 0 };
  }
  return on ? { state: 1, pace: s.mbps > 0 ? speedLevel(s.mbps) : 0 } : dark;
}
