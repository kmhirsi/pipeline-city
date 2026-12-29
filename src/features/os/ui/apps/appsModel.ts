// The Apps tab in words (AppsPage.tsx draws it): what the load balancer needs before this machine can have it. Pure.

import { BALANCER } from '@/features/network/sim/balancer';
import type * as rackNet from '@/features/network/sim/rackNetTypes';
import { moveTo } from '@/features/network/ui/balancerModel';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';
import type { MachineSummary } from '@/worker/protocol';

export const GAIN =
  'The router gives the clients to your machines in turn, a busy one too. This app knows how long each kind of job takes on each machine, and gives a client to the one that ends his job first. When a machine stops, its waiting jobs go to the others.';

export interface Offer {
  /** The button, and whether it works now. */
  button: string;
  can: boolean;
  price: string;
  needs: string;
  /** What keeps the player from it, or what the install does; empty: nothing. */
  note: string;
  tone: '' | 'warn';
  /** The part that this machine lacks for it. */
  need?: PickerKind;
}

const NEEDS = `Needs a second machine, OS ${BALANCER.osTier} and ${BALANCER.baseKib + BALANCER.connKib * BALANCER.places.small}K of memory.`;

interface Facts {
  /** Null before its level, or while there is one machine. */
  b: rackNet.SnapBalancer | null;
  m: MachineSummary;
  machines: readonly MachineSummary[];
  money: number;
  level: number;
}

const refused = (price: string, button: string, note: string): Offer => ({
  button,
  can: false,
  price,
  needs: NEEDS,
  note,
  tone: 'warn',
});

/** The load balancer for a machine that does not have it. */
export function balancerOffer({ b, m, machines, money, level }: Facts): Offer {
  const owned = b?.owned === true,
    cost = b?.price ?? BALANCER.price,
    price = owned ? 'Yours' : `$${cost.toLocaleString('en-US')}`;
  if (b === null && level < BALANCER.level) {
    return refused(price, 'Locked', `Opens at level ${BALANCER.level}.`);
  }
  if (b === null || machines.length < 2) {
    return refused(price, owned ? 'Install' : 'Buy', 'With one machine there is nobody to share the clients with.');
  }
  const move = moveTo(b, { m, money }),
    on = machines.find((x) => x.id === b.machine);
  const label = on ? 'Move here' : 'Install',
    button = owned ? label : 'Buy';
  if (move?.can !== true) {
    const poor = `You have $${Math.floor(money).toLocaleString('en-US')}.`,
      note = move?.need === undefined ? poor : move.note;
    return { ...refused(price, button, note), ...(move?.need && { need: move.need }) };
  }
  const where = on ? `It runs on ${on.name} now. ` : '';
  return { button, can: true, price, needs: NEEDS, note: `${where}${move.note}`, tone: '' };
}
