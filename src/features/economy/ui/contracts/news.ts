// What a toast says of the contracts between two snapshots: one missed its first read, one ended badly, a rule took one or went off. Pure.

import { fmtMoney } from '@/core/ui/logic';
import type { Hint } from '@/core/ui/logicHints';
import type { ContractsSnap } from '@/worker/game/types';
import { missesLeft } from '../../sim/contractFit';

interface Seen {
  contracts: ContractsSnap | undefined;
  tick: number;
}

const deal = (id: string, text: string, more: Partial<Hint> = {}): Hint => ({
  id,
  text,
  jobs: true,
  deals: true,
  ...more,
});

/** A contract that is gone before its time: the data was lost, or too many reads were missed. */
function ended(before: ContractsSnap, now: ContractsSnap, ticks: number): Hint | null {
  const c = before.active.find((x) => x.left > ticks && !now.active.some((y) => y.id === x.id));
  return c
    ? deal(`contract-end:${c.id}`, `The contract with ${c.client} ended early. The history says why.`, { risk: true })
    : null;
}

function missed(before: ContractsSnap, now: ContractsSnap): Hint | null {
  for (const c of now.active) {
    const was = before.active.find((x) => x.id === c.id);
    if (was && c.missed > was.missed && (was.missed === 0 || missesLeft(c) === 0)) {
      return missesLeft(c) === 0
        ? deal(`contract-last:${c.id}`, `${c.client}: one more missed read ends the contract.`, { risk: true })
        : deal(`contract-miss:${c.id}`, `${c.client}: a read was missed. It cost ${fmtMoney(c.fee)}.`, { risk: true });
    }
  }
  return null;
}

function rules(before: ContractsSnap, now: ContractsSnap): Hint | null {
  const [line] = now.rules.log,
    off = Object.entries(now.rules.rules).find(
      ([id, r]) => r.off !== undefined && Object.entries(before.rules.rules).some(([k, x]) => k === id && x.on),
    );
  if (off) {
    return deal(`rule-off:${off[0]}`, `Your rule stopped: ${off[1].off ?? ''}.`);
  }
  const isNew = line?.took === true && !before.rules.log.some((l) => l.took && l.offer === line.offer);
  return isNew
    ? deal(`rule-took:${line.offer}`, `Accepted for you. ${line.client}: ${line.text}.`, { good: true })
    : null;
}

export function contractNews(before: Seen, now: Seen): Hint | null {
  const [a, b] = [before.contracts, now.contracts];
  return a && b ? (ended(a, b, now.tick - before.tick) ?? missed(a, b) ?? rules(a, b)) : null;
}
