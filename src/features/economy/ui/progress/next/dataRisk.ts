// A contract that ends badly if nothing changes, and an order that is behind its time (docs/UI.md "The next step"). Pure.
import { fmtMoney } from '@/core/ui/logic';
import type { ContractSnap } from '@/worker/game/types';
import { missesLeft } from '../../../sim/contractFit';
import { isBehind } from '../../contracts/orderRow';
import type * as advice from './advice';

const inDanger = (c: ContractSnap): boolean => !c.move && (missesLeft(c) === 0 || c.late || c.cause === 'queue');

/** The data on a machine that runs: one that is off or not ready has its own advice (`stops.ts`), which is the cure. */
function data(a: advice.Ask): advice.Advice[] {
  const { machines } = a,
    risk = (a.s.contracts?.active ?? [])
      .filter((c) => inDanger(c) && machines.some((m) => m.id === (c.machine ?? 1) && m.offline === null))
      .toSorted((x, y) => missesLeft(x) - missesLeft(y)),
    [c] = risk;
  if (!c) {
    return [];
  }
  const last = missesLeft(c) === 0,
    machine = c.machine ?? 1;
  return [
    {
      id: `data-risk:${c.id}`,
      weight: 'slow',
      cost: last ? 0.6 : 0.3,
      machine,
      head: last ? `${c.client}: the next miss ends the contract` : `${c.client}: reads come too late`,
      why: last
        ? `It would cost ${fmtMoney(c.breach)} and reputation. A faster or calmer drive helps.`
        : `Each miss costs ${fmtMoney(c.fee)}. A faster or calmer drive helps.`,
      fix: { label: 'Move the data', act: { go: { to: 'contracts' } } },
    },
  ];
}

function order({ s, machines }: advice.Ask): advice.Advice[] {
  const o = s.orders?.active;
  return o && isBehind(o) && o.missing.length === 0 && machines.some((m) => m.offline === null)
    ? [
        {
          id: `order-late:${o.id}`,
          weight: 'slow',
          cost: 0.1,
          machine: null,
          head: `The order of ${o.client} is behind`,
          why: `The ${fmtMoney(o.bonus)} bonus is lost if it stays so. There is no fee.`,
          fix: { label: 'See the order', act: { go: { to: 'contracts' } } },
        },
      ]
    : [];
}

export const dataRisk = (a: advice.Ask): advice.Advice[] => [...data(a), ...order(a)];
