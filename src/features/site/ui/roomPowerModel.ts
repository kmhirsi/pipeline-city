// What the Room power window says of each circuit and of the air (SITE.md "The panel"). Pure: `SnapSite` in, words and shares out.
import { fmtTicks } from '@/core/ui/logic';
import type { SnapSite } from '@/worker/protocol';
import { HOT_ROOM_C } from '../sim/climate';

export type SnapCircuit = SnapSite['power']['circuits'][number];
export type SnapLoad = SnapCircuit['loads'][number];
export type Tone = 'ok' | 'warn' | 'bad';

export interface State {
  tone: Tone;
  word: string;
  /** What it means, and what the player can do. */
  say: string;
}

export const fmtWatts = (w: number): string => `${Math.round(w).toLocaleString('en-US')} W`;

/** Watts that are left on the wire for all day: under zero when it carries more. */
const spare = (c: SnapCircuit): number => Math.round(c.continuousW - c.watts);

export function stateOf(c: SnapCircuit, cut = false): State {
  if (cut) {
    return { tone: 'bad', word: 'No power', say: 'The power company has cut the wall. Pay the bill first.' };
  }
  if (!c.closed) {
    return c.latchIn > 0
      ? { tone: 'bad', word: 'Tripped', say: `The breaker is still hot. It holds again in ${fmtTicks(c.latchIn)}.` }
      : {
          tone: 'bad',
          word: 'Off',
          say: 'Take load away first, then switch it on. With the same load it trips again.',
        };
  }
  if (c.tripIn !== null) {
    return {
      tone: 'bad',
      word: `Trips in ${fmtTicks(c.tripIn)}`,
      say: `It carries more than its ${c.amps} A. All that is on it stops at once.`,
    };
  }
  if (c.warm || spare(c) < 0) {
    const over =
      spare(c) < 0 ? `${fmtWatts(-spare(c))} over what the wire is made for all day.` : 'The wire cools down.';
    return {
      tone: 'warn',
      word: c.warm ? 'Wire is warm' : 'Wire gets warm',
      say: `${over} It holds, with nothing left for a peak.`,
    };
  }
  return { tone: 'ok', word: 'Fine', say: `${fmtWatts(spare(c))} left for all day.` };
}

interface Row extends SnapLoad {
  /** What the row stands for, when that is more than one thing. */
  parts?: string;
}

/** What is on a circuit, the hungriest first. The small things of the desk share one row: nobody moves them. */
export function rowsOf(c: SnapCircuit): Row[] {
  const gear = c.loads.filter((l) => l.kind === 'gear' && l.watts > 0);
  const rows: Row[] = c.loads.filter((l) => l.kind !== 'gear');
  if (gear.length > 0) {
    const watts = gear.reduce((sum, l) => sum + l.watts, 0);
    const parts = gear.map((l) => `${l.name} ${fmtWatts(l.watts)}`).join(', ');
    rows.push({ id: 'gear', name: 'Desk and network', kind: 'gear', watts, outlets: [c.id], parts });
  }
  return rows.toSorted((a, b) => b.watts - a.watts);
}

/** One part of the bar: the share of its length. */
interface Segment {
  id: string;
  name: string;
  kind: SnapLoad['kind'];
  watts: number;
  share: number;
}

/** The bar is as long as the breaker's rating, or as the load when that is more. */
export function barOf(c: SnapCircuit): { segments: Segment[]; continuous: number; rated: number } {
  const full = Math.max(c.ratedW, c.watts);
  return {
    segments: rowsOf(c)
      .filter((l) => l.watts > 0)
      .map(({ id, name, kind, watts }) => ({ id, name, kind, watts, share: watts / full })),
    continuous: c.continuousW / full,
    rated: c.ratedW / full,
  };
}

export const otherOutlet = (c: SnapCircuit, l: SnapLoad): SnapLoad['outlets'][number] | null =>
  l.outlets.find((id) => id !== c.id) ?? null;

export function airState({ airC, heatW, heldW, airCon }: SnapSite['climate']): State {
  const deg = Math.round(airC);
  if (airCon?.on === true && airCon.coolingW > airCon.maxW * 0.98 && airC > airCon.targetC + 1) {
    return {
      tone: 'warn',
      word: 'At its limit',
      say: 'The air conditioner moves all the heat it can, and it is not enough.',
    };
  }
  if (deg >= HOT_ROOM_C) {
    return {
      tone: deg >= 35 ? 'bad' : 'warn',
      word: 'Hot room',
      say: 'Every part takes in this air, so every part runs hotter by as much.',
    };
  }
  if (deg > 25) {
    return {
      tone: 'warn',
      word: heatW > heldW ? 'Gets warmer' : 'Warm',
      say: 'The building cannot take out all the heat.',
    };
  }
  return deg < 25
    ? { tone: 'ok', word: 'Cool', say: 'Every part runs cooler by as much.' }
    : { tone: 'ok', word: 'Normal', say: 'The building holds this temperature by itself.' };
}

/** A short peak is no trouble: a breaker counts once it lets go within this many ticks. */
const SOON_TICKS = 180;

const troubled = (c: SnapCircuit): boolean => c.owned && (!c.closed || c.warm || (c.tripIn ?? Infinity) <= SOON_TICKS);

/** The worst thing that the player must know of the circuits, for the read-out in the top bar: null when all is well. */
export function trouble({ power }: SnapSite): State | null {
  if (power.cut) {
    return null; // (the bill says it)
  }
  const states = power.circuits.filter((c) => troubled(c)).map((c) => stateOf(c));
  return states.find((s) => s.tone === 'bad') ?? states[0] ?? null;
}

interface Alert {
  id: string;
  text: string;
  /** It speaks each time, not once in a while. */
  always?: true;
}

function circuitAlert(c: SnapCircuit): Alert[] {
  const name = c.name.toLowerCase();
  if (!c.closed) {
    // (a breaker that the player switches off is cold)
    return c.latchIn > 0
      ? [
          {
            id: `room:trip:${c.id}`,
            text: `The breaker of the ${name} tripped. All that was on it is off.`,
            always: true,
          },
        ]
      : [];
  }
  if (c.tripIn !== null && c.tripIn <= SOON_TICKS) {
    return [
      {
        id: `room:soon:${c.id}`,
        text: `The ${name} carries ${fmtWatts(c.watts)}. Its breaker lets go soon.`,
      },
    ];
  }
  return c.warm
    ? [
        {
          id: `room:warm:${c.id}`,
          text: `The wire of the ${name} is warm. It is made for ${fmtWatts(c.continuousW)} all day.`,
        },
      ]
    : [];
}

/** What stands now that the player must hear of. */
export function alertsOf({ power, climate }: SnapSite): Alert[] {
  const hot = climate.airC >= HOT_ROOM_C;
  return [
    ...(power.cut ? [] : power.circuits.filter((c) => c.owned).flatMap((c) => circuitAlert(c))),
    ...(hot ? [{ id: 'room:hot', text: `The room is ${Math.round(climate.airC)} °C. Every part runs hotter.` }] : []),
  ];
}
