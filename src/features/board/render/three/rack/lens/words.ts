// The words of the overlays at a rack (docs/render/rack.md "The overlays"): one for each device beside the rack, one for the rack from afar, and one for each part of
// the server that is open. In the words of the PC's lenses. Pure: the places are the rack's own (`marks.ts`), and what each shows comes from the state.
import { RACK_SWITCH, switchWatts } from '@/features/network/sim/rackswitch';
import { wattsText } from '../../power/ledger';
import type * as tagTypes from '../../air/tagTypes';
import type * as gearstateTypes from '../gearstate';
import { drawOf } from '../state';
import type * as stateTypes from '../state';

/** The overlay that shows: the power, the air and its heat, the network, the work, how each server is. */
export type LensMode = 'power' | 'air' | 'net' | 'work' | 'status';

/** What the lens reads of a server beside its state. */
export interface ServerNow {
  name: string;
  /** Its lowest unit. */
  unit: number;
  state: stateTypes.ServerState;
  /** What it takes from the wall (W), how busy its processors are (0 to 1), and what goes over its network cable (Mbit/s). */
  watts: number;
  load: number;
  mbps: number;
  /** Clients cannot reach it. */
  offline: boolean;
  /** How it is, in the words of the Status overlay (`machineWord`), and whether that asks for a person; null: another tag says it. */
  word: { text: string; bad: boolean } | null;
}
export interface RackNow {
  name: string;
  /** From the foot up. */
  servers: readonly ServerNow[];
  power: gearstateTypes.RackPower;
  /** The way of the rack's switch to the router: its speed and what goes over it (Mbit/s), and whether clients wait for it. Null: no cable. */
  uplink: { mbps: number; used: number; full: boolean } | null;
}

/** What a word is about: a device by its lowest unit, a strip, or the rack. */
export type At = number | 'strip a' | 'strip b' | 'switch' | 'battery' | 'rack';
export interface Word extends Pick<tagTypes.AirTag, 'text' | 'tone' | 'tempC' | 'role'> {
  at: At;
}

const HUB = { tone: 'watts', role: 'hub' } as const,
  USE = { tone: 'watts', role: 'use' } as const;
const count = (n: number): string => Math.round(n).toLocaleString('en-US');
const word = (at: At, says: readonly [name: string, value: string], more: Omit<Word, 'at' | 'text'>): Word => ({
  at,
  text: `${says[0].toUpperCase()} · ${says[1]}`,
  ...more,
});
const off = (at: At, name: string, value = 'OFF'): Word => word(at, [name, value], { tone: 'dim' });
const bad = (at: At, name: string, value: string): Word => word(at, [name, value], { tone: 'warn' });
const degrees = (t: number): string => `${Math.round(t)}°C`;

/** What the switch of a rack takes now (W). */
export function switchDraw({ switch: sw }: gearstateTypes.RackPower): number {
  if (sw?.on !== true) {
    return 0;
  }
  const up = sw.ports.map((p) => p.up),
    { ports } = RACK_SWITCH.copper;
  return switchWatts(
    { copper: up.slice(0, ports).filter(Boolean).length, cages: up.slice(ports).filter(Boolean).length },
    Math.max(0, ...sw.ports.map((p) => p.busy)),
  );
}
/** What the servers and the switch of a rack take together (W). */
export const rackWatts = ({ servers, power }: RackNow): number =>
  servers.reduce((n, s) => n + s.watts, 0) + switchDraw(power);

const isOn = ({ state }: ServerNow): boolean => state.power === 'on';

/** The word of a server in an overlay. */
const SERVER_WORD: Record<LensMode, (s: ServerNow) => Word | null> = {
  power: (s) => {
    const { supplies, power } = s.state;
    if (power === 'off' || supplies.every((p) => !p.live)) {
      return bad(s.unit, s.name, 'NO POWER');
    }
    if (supplies.some((p) => p.failed)) {
      return bad(s.unit, s.name, `${wattsText(s.watts)}, ONE SUPPLY IS DEAD`);
    }
    return isOn(s) ? word(s.unit, [s.name, wattsText(s.watts)], USE) : off(s.unit, s.name);
  },
  air: (s) => {
    if (!isOn(s)) {
      return off(s.unit, s.name);
    }
    return s.state.fans.some((f) => f.failed)
      ? bad(s.unit, s.name, `${degrees(s.state.outletC)}, A FAN IS DEAD`)
      : word(s.unit, [s.name, degrees(s.state.outletC)], { tone: 'heat', tempC: s.state.outletC });
  },
  net: (s) => {
    if (!isOn(s)) {
      return off(s.unit, s.name);
    }
    return s.offline
      ? bad(s.unit, s.name, 'NO LINK')
      : word(s.unit, [s.name, `${count(s.mbps)} Mbit/s`], { tone: 'net' });
  },
  work: (s) =>
    isOn(s) ? word(s.unit, [s.name, `${Math.round(100 * s.load)}% BUSY`], { tone: 'net' }) : off(s.unit, s.name),
  status: (s) => s.word && word(s.unit, [s.name, s.word.text.toUpperCase()], { tone: s.word.bad ? 'warn' : 'dim' }),
};

/** The words of the gear that hands the power on. */
function powerGear(now: RackNow): Word[] {
  const { battery, strips, switch: sw } = now.power,
    out: Word[] = [];
  if (battery?.mode === 'battery') {
    out.push(bad('battery', 'Battery supply', `ON ITS BATTERY, ${Math.round(100 * battery.charge)}%`));
  } else if (battery?.mode === 'off') {
    out.push(bad('battery', 'Battery supply', 'NO POWER'));
  } else if (battery) {
    out.push(word('battery', ['Battery supply', wattsText(battery.watts)], HUB));
  }
  for (const k of ['a', 'b'] as const) {
    const s = strips?.[k];
    if (s) {
      const name = `Strip ${k}`,
        at = `strip ${k}` as const;
      out.push(s.tripped ? bad(at, name, 'NO POWER') : word(at, [name, `${s.amps.toFixed(1)} A`], HUB));
    }
  }
  if (sw) {
    const draw = switchDraw(now.power);
    out.push(sw.on ? word('switch', ['Switch', wattsText(draw)], USE) : bad('switch', 'Switch', 'NO POWER'));
  }
  return out;
}

/** The word of the switch in the network overlay: how full its way to the router is. */
function netGear({ power, uplink }: RackNow): Word[] {
  if (!power.switch) {
    return [];
  } else if (!power.switch.on) {
    return [bad('switch', 'Switch', 'NO POWER')];
  } else if (!uplink) {
    return [bad('switch', 'Switch', 'NO CABLE TO THE ROUTER')];
  }
  const { used, mbps, full } = uplink;
  return [word('switch', ['Uplink', `${count(used)} OF ${count(mbps)} Mbit/s`], { tone: full ? 'limit' : 'net' })];
}

/** One word for each device of a rack that has something to say in this overlay. */
export function wordsOf(mode: LensMode, now: RackNow): Word[] {
  const gear = { power: powerGear, net: netGear, air: null, work: null, status: null }[mode];
  return [...now.servers.flatMap((s) => SERVER_WORD[mode](s) ?? []), ...(gear?.(now) ?? [])];
}

/** The one word of a rack that is far away; null: it has nothing to say. */
export function totalOf(mode: LensMode, now: RackNow): Word | null {
  const { name, servers } = now,
    on = servers.filter((s) => isOn(s)),
    alarm = wordsOf(mode, now).filter((w) => w.tone === 'warn'),
    value = {
      power: (): Word => word('rack', [name, wattsText(rackWatts(now))], USE),
      air: (): Word => {
        const outC = Math.max(...on.map((s) => s.state.outletC));
        return word('rack', [name, degrees(outC)], { tone: 'heat', tempC: outC });
      },
      net: (): Word => word('rack', [name, `${count(on.reduce((n, s) => n + s.mbps, 0))} Mbit/s`], { tone: 'net' }),
      work: (): Word =>
        word('rack', [name, `${Math.round((100 * on.reduce((n, s) => n + s.load, 0)) / on.length)}% BUSY`], {
          tone: 'net',
        }),
      status: null,
    }[mode];
  // (in the Status overlay the marks and the tag of the server in view stand for the rack)
  if (!value || (servers.length === 0 && !now.power.switch)) {
    return null;
  } else if (alarm.length > 0) {
    return bad('rack', name, alarm.length === 1 ? (alarm[0]?.text ?? '') : `${alarm.length} PROBLEMS`);
  }
  return on.length === 0 ? off('rack', name) : value();
}

/** A part of an open server: which one (`marks.ts` has its place), and its word. */
export type PartAt = `${'cpu' | 'ram' | 'card' | 'supply'} ${number}` | 'fans' | 'drives' | 'in' | 'out';
export interface PartWord extends Pick<tagTypes.AirTag, 'text' | 'tone' | 'tempC' | 'role'> {
  at: PartAt;
}
const part = (at: PartAt, text: string, more: Omit<PartWord, 'at' | 'text'>): PartWord => ({ at, text, ...more });
const sum = (a: readonly number[]): number => a.reduce((n, x) => n + x, 0);

/** The parts that work, by the rows of the state: the name of each, its place and its draw (W). */
function rowsOf(s: stateTypes.ServerState): { at: PartAt; name: string; work: number; tempC: number; watts: number }[] {
  const draw = drawOf(s);
  return (
    [
      ['cpu', s.cpus, draw.cpu],
      ['ram', s.memory, draw.memory],
      ['card', s.cards, draw.card],
    ] as const
  ).flatMap(([at, row, watts]) =>
    row.flatMap(({ empty, work, tempC }, k) =>
      empty === true
        ? []
        : [{ at: `${at} ${k}` as const, name: `${at.toUpperCase()} ${k + 1}`, work, tempC, watts: watts[k] ?? 0 }],
    ),
  );
}

/** The words of the parts of an open server. */
const PART_WORDS: Record<LensMode, (s: stateTypes.ServerState) => PartWord[]> = {
  power: (s) => {
    const draw = drawOf(s);
    return [
      ...rowsOf(s).map(({ at, name, watts }) => part(at, `${name} ${wattsText(watts)}`, USE)),
      part('fans', `FANS ${wattsText(sum(draw.fan))}`, USE),
      part('drives', `DRIVES ${wattsText(sum(draw.drive))}`, USE),
      ...s.supplies.flatMap((p, k) =>
        p.empty === true
          ? []
          : [
              p.failed || !p.live
                ? part(`supply ${k}`, `SUPPLY ${k + 1} ${p.failed ? 'IS DEAD' : 'HAS NO POWER'}`, { tone: 'warn' })
                : part(`supply ${k}`, `SUPPLY ${k + 1} ${wattsText(p.watts)}`, HUB),
            ],
      ),
    ];
  },
  air: (s) => {
    const heat = (at: PartAt, name: string, tempC: number): PartWord =>
        part(at, `${name} ${degrees(tempC)}`, { tone: 'heat', tempC }),
      dead = s.fans.filter((f) => f.failed).length,
      fastest = Math.max(0, ...s.fans.map((f) => f.speed));
    return [
      heat('in', 'AIR IN', s.inletC),
      ...rowsOf(s).map(({ at, name, tempC }) => heat(at, name, tempC)),
      dead > 0
        ? part('fans', `${dead} OF ${s.fans.length} FANS ${dead === 1 ? 'IS' : 'ARE'} DEAD`, { tone: 'warn' })
        : part('fans', `FANS ${Math.round(100 * fastest)}%`, { tone: 'dim' }),
      heat('out', 'AIR OUT', s.outletC),
    ];
  },
  net: () => [],
  work: (s) => [
    ...rowsOf(s).map(({ at, name, work }) => part(at, `${name} ${Math.round(100 * work)}%`, { tone: 'net' })),
    part('drives', `${s.drives.filter((d) => d.work > 0).length} DRIVES WORK`, { tone: 'net' }),
  ],
  status: () => [],
};

export const partWords = (mode: LensMode, s: stateTypes.ServerState): PartWord[] =>
  s.power === 'on' ? PART_WORDS[mode](s) : [];
