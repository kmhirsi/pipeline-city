// The hints of the UI: what triggers each toast and how they queue (logic.ts).

import type { Snapshot } from '../../worker/game/game';
import { RUN_FAULTS } from './logicDeps';
import { totalStalls } from './logicStats';

// ---- hints ----

export interface Hint {
  id: string;
  text: string;
  /** The machine out of view that it speaks of: the toast can show it. */
  machine?: number;
  /** It speaks of the power or the air of the room: the toast can open the Room power window. */
  room?: true;
  /** It speaks of the job log: the toast can open it. */
  jobs?: true;
  /** It speaks of a part to buy: the toast can open the shop at it. */
  shop?: string;
  /** Good news: it comes with a tick. */
  good?: true;
  /** A true risk: something is lost if the player does nothing. Only these play the warning sound. */
  risk?: true;
}

export const HINTS: Record<string, Hint> = {
  stall: { id: 'stall', text: 'The CPU is waiting instead of working. A faster CPU or faster memory wastes less.' },
  throttle: {
    id: 'throttle',
    text: 'Too hot: the processor slows itself down. Better cooling or a lower clock helps.',
  },
  overheat: {
    id: 'overheat',
    text: 'Overheating: errors are restarting jobs. Cool it down before it burns.',
    risk: true,
  },
  queue: { id: 'queue', text: 'Keys are piling up. Slow answers cost reputation, and reputation brings demand.' },
  burnt: { id: 'burnt', text: 'A part burnt out. Buy a replacement of the same kind.', risk: true },
  trip: {
    id: 'trip',
    text: 'The power supply tripped. Power cycle it, then cut the load or buy a bigger one.',
    risk: true,
  },
  brownout: {
    id: 'brownout',
    text: 'The power supply is overloaded and everything slows down. Upgrade it or lower the clock.',
    risk: true,
  },
  looseFan: {
    id: 'looseFan',
    text: 'A fan is not plugged in, so it does not turn and cools less. Plug it into its header.',
  },
  keyIgnored: {
    id: 'keyIgnored',
    text: 'Without an OS the machine only looks for a program at boot: power off and on to load this key.',
  },
  osFull: { id: 'osFull', text: 'The OS queue is full. A plugged key waits until a job finishes.' },
  retiredKeys: {
    id: 'retiredKeys',
    text: 'You are online: jobs come over the network now. Keys left on the desk expire without penalty.',
  },
  spoolFull: {
    id: 'spoolFull',
    text: 'The line of jobs on the drive is full: new jobs wait and may expire. The alert says what helps.',
    risk: true,
  },
  linkDown: {
    id: 'linkDown',
    text: 'The network is down. Jobs on the drive are safe. After five minutes, USB keys come back at a third of the rate.',
    risk: true,
  },
  saturated: {
    id: 'saturated',
    text: 'The network takes no more jobs at once. A faster plan will not help: a faster CPU, a bigger OS or a bigger router will.',
  },
  order: {
    id: 'order',
    text: 'Two clients have an order with a bonus. Take one or let them go: they are in the job log.',
    jobs: true,
    good: true,
  },
};

/** The hints that explain a thing or bring news. Each of the others tells what to do: that is the job of the "Next" line, and two voices can disagree. */
const NEWS: ReadonlySet<string> = new Set(['queue', 'retiredKeys', 'order']);

/** Does this hint stay silent while the "Next" line speaks? */
export const isAdvice = (id: string): boolean => id in HINTS && !NEWS.has(id);

/** Hint ids triggered by this snapshot (ignores whether they were already shown). */
export function triggeredHints(s: Snapshot): string[] {
  const out: string[] = [];
  if (totalStalls(s.counters) > 0) {
    out.push('stall');
  }
  if (s.devices.some((d) => !d.burnt && d.throttle < 1)) {
    out.push('throttle');
  }
  if (s.devices.some((d) => !d.burnt && d.unstable)) {
    out.push('overheat');
  }
  if (s.queueLength >= 3) {
    out.push('queue');
  }
  if (s.devices.some((d) => d.burnt)) {
    out.push('burnt');
  }
  // (what the alerts of the machine say too: one test for both)
  const faults = (['trip', 'brownout', 'looseFan', 'keyIgnored', 'osFull'] as const).filter((id) => RUN_FAULTS[id](s));
  // (only for a player who never took one: the others read of new offers in a toast of their own)
  const order = s.orders && !s.orders.known && s.orders.offers.length > 0 ? ['order'] : [];
  return [...out, ...faults, ...netHints(s), ...order];
}

/** The network hints (docs/NETWORK.md): what the link does to the keys, the port, the spool and the line itself. */
function netHints(s: Snapshot): string[] {
  const out: string[] = [];
  const n = s.net;
  if (n.usbRetired && n.retiredKeys > 0) {
    out.push('retiredKeys');
  }
  out.push(...(['spoolFull', 'linkDown'] as const).filter((id) => RUN_FAULTS[id](s)));
  if (n.state === 'saturated') {
    out.push('saturated');
  }
  return out;
}

/** Hints shown at once. */
const MAX_TOASTS = 1;

/** Move queued hints into the visible list until `max` are visible. Pure. */
export function fillToasts(visible: Hint[], queue: Hint[], max = MAX_TOASTS): { visible: Hint[]; queue: Hint[] } {
  const room = Math.max(0, max - visible.length);
  return { visible: [...visible, ...queue.slice(0, room)], queue: queue.slice(room) };
}

export function newHints(s: Snapshot, seen: ReadonlySet<string>): Hint[] {
  return triggeredHints(s)
    .filter((id) => !seen.has(id))
    .flatMap((id) => {
      const hint = HINTS[id];
      return hint ? [hint] : [];
    });
}
