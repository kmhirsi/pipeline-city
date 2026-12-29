// More clients than the machines have time for (docs/UI.md "The next step"). Pure.
import { CLIENT_TYPES } from '@/features/business/sim/clientTypes';
import { PRICES } from '@/features/business/sim/config';
import type { Snapshot } from '@/worker/protocol';
import type * as advice from './advice';

type Ask = advice.Ask;
type Advice = advice.Advice;

type TypeSnap = NonNullable<NonNullable<Snapshot['business']>['market']>['types'][number];

const HIGHER = { cheap: 'normal', normal: 'premium' } as const;

const PLACE = { normal: 1, premium: 2 } as const;

/** From here the machines have no time left. */
const FULL = 0.9;

/** Fewer lost requests a minute than this are chance. */
const LOST = 0.05;

/** The higher price that brings at least the same money with fewer clients, or null. */
function dearer(t: TypeSnap): 'normal' | 'premium' | null {
  if (t.price === 'premium' || !t.here || t.lost < LOST) {
    return null;
  }
  const next = HIGHER[t.price],
    served = Math.max(0, t.requests - t.lost),
    after = t.atPrice[PLACE[next]] ?? 0;
  return after < t.requests && after * PRICES[next].pay >= served * PRICES[t.price].pay ? next : null;
}

/** More clients than the machines have time for: a higher price brings fewer of them and no less money. */
export function overload({ s }: Ask): Advice[] {
  const { business } = s;
  if (!business?.market || business.accounts.busy < FULL) {
    return [];
  }
  const [worst] = business.market.types
    .flatMap((t) => {
      const price = dearer(t);
      return price ? [{ t, price }] : [];
    })
    .toSorted((x, y) => y.t.lost - x.t.lost);
  if (!worst) {
    return [];
  }
  const { t, price } = worst,
    { name } = CLIENT_TYPES[t.id];
  return [
    {
      id: `price:${t.id}`,
      weight: 'slow',
      cost: Math.min(0.8, t.lost / Math.max(t.requests, LOST)),
      machine: null,
      head: `More ${name} clients come than you can serve`,
      why: 'Some leave and lower your reputation. With a higher price fewer come, and they bring as much money.',
      fix: {
        label: `Set the ${price} price`,
        act: { send: [{ type: 'setPrice', client: t.id, price }] },
        undo: [{ type: 'setPrice', client: t.id, price: t.price }],
        done: `${name} clients pay the ${price} price`,
      },
    },
  ];
}
