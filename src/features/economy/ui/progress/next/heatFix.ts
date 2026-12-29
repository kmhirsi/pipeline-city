// What helps a hot machine, from the advice that the sim gives on its heat (`board/sim/heat/advice.ts`): a cable, a part that the player can buy now, the air
// conditioner, or a lower clock. Pure.
import type { MachineSummary, Snapshot, ToSim } from '@/worker/protocol';
import { getSpec } from '@/features/board/sim/specs';
import { TARGET_MIN_C } from '@/features/site/sim/climate';
import { shortName } from '../../shop/pickerText';
import type { Ask, Fix } from './advice';
import { offerNow } from './stops';

/** One press takes this part of the clock away. */
const STEP = 0.8;

export interface Help {
  /** What the fix does, as a sentence. */
  why: string;
  fix: Fix;
}

/** The processor of the machine in view on a lower clock, or null: it is at its lowest. */
export function slower({ cpuClock }: Snapshot, machine: number, to?: number): Help | null {
  if (cpuClock === null || cpuClock.value <= cpuClock.min) {
    return null;
  }
  const clock = to ?? Math.max(cpuClock.min, Math.round(cpuClock.value * STEP));
  return clock >= cpuClock.value
    ? null
    : {
        why: 'A lower clock takes less power and makes less heat. The jobs run a little slower.',
        fix: {
          label: 'Lower the clock',
          act: { send: [{ type: 'setCpuClock', clock, machine }] },
          undo: [{ type: 'setCpuClock', clock: cpuClock.value, machine }],
          done: 'The processor runs on a lower clock',
        },
      };
}

/** A clock over the normal one is the player's own: back to normal is the first fix, and it is free. */
export function overclocked(s: Snapshot, machine: number): Help | null {
  const cpu = s.devices.find((d) => d.kind === 'cpu' && !d.burnt),
    base = cpu && getSpec(cpu.spec)?.clock?.base;
  return base !== undefined && s.cpuClock !== null && s.cpuClock.value > base ? slower(s, machine, base) : null;
}

const plug = (cable: string, machine: number): Help => {
  const on: ToSim = { type: 'connectCable', cable, machine };
  return {
    why: 'A fan is not plugged in, so it does not turn.',
    fix: {
      label: 'Plug it in',
      act: { send: [on] },
      undo: [{ type: 'disconnectCable', cable, machine }],
      done: 'The fan turns',
    },
  };
};

function cooler(s: Snapshot, id: string, at: { slotId: string | undefined; machine: number }): Help | null {
  const offer = offerNow(s, id),
    { slotId, machine } = at,
    own = s.inventory.some((i) => i.spec === id);
  if (!offer) {
    return null;
  }
  const isRoom = offer.kind === 'room',
    send: ToSim = isRoom
      ? { type: 'purchase', id }
      : { type: 'buyFit', id, ...(slotId === undefined ? {} : { slotId }), machine },
    name = shortName(offer.name);
  return {
    why: isRoom ? `The room is hot. An ${name.toLowerCase()} cools it.` : `The ${name} cools it better.`,
    fix: {
      label: own ? 'Fit it' : `Buy${isRoom ? '' : ' and fit'}`,
      ...(own ? {} : { price: offer.price }),
      act: { send: [send] },
      done: `${name} is in`,
    },
  };
}

/** The room's own switch: on, and as cool as it goes. */
function airOn({ site }: Snapshot): Help | null {
  const { airCon } = site.climate;
  if (!airCon || (airCon.on && airCon.targetC <= TARGET_MIN_C)) {
    return null;
  }
  const { on, targetC } = airCon,
    cooler5 = Math.max(TARGET_MIN_C, targetC - (on ? 5 : 0));
  return {
    why: 'The room is hot, and the air conditioner can do more.',
    fix: {
      label: on ? 'Cool the room more' : 'Switch the air on',
      act: { send: [{ type: 'setAirCon', on: true, targetC: cooler5 }] },
      undo: [{ type: 'setAirCon', on, targetC }],
      done: 'The air conditioner cools the room',
    },
  };
}

/** The help for a hot machine that the player can have now, or null. */
export function coolIt({ s, view }: Ask, { id, heat }: MachineSummary): Help | null {
  const fix = heat?.advice?.fix ?? null,
    clock = id === view ? slower(s, id) : null;
  if (fix?.do === 'look') {
    return fix.id.startsWith('seat.') ? plug(fix.id.slice('seat.'.length), id) : null;
  }
  if (fix?.do === 'shop') {
    return cooler(s, fix.id, { slotId: fix.slot, machine: id }) ?? clock;
  }
  return fix?.do === 'room' ? (airOn(s) ?? clock) : clock;
}
