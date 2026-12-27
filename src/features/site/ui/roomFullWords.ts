// What the last card says (`RoomFull.tsx`): what the player has built. Pure.

import { fmtMoney } from '@/core/ui/logic';
import type { Snapshot } from '@/worker/game/game';
import type { MachineSummary } from '@/worker/protocol';

interface Built {
  icon: 'bolt' | 'rack' | 'check' | 'dollar' | 'play';
  text: string;
}

const count = (n: number, one: string): string => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`;

export function builtWords(
  { completed, site }: Pick<Snapshot, 'completed' | 'site'>,
  machines: readonly Pick<MachineSummary, 'kind' | 'incomePerMinute'>[],
): Built[] {
  const pcs = machines.filter((m) => m.kind === 'pc').length,
    income = machines.reduce((sum, m) => sum + m.incomePerMinute, 0);
  return [
    {
      icon: 'bolt',
      text: `${(site.power.full?.goalW ?? 0).toLocaleString('en-US')} W, day and night: the flat has no more`,
    },
    { icon: 'rack', text: `${count(pcs, 'PC')} and ${count(machines.length - pcs, 'server')} at work` },
    { icon: 'check', text: `${count(completed, 'job')} done since your first key` },
    { icon: 'dollar', text: `${fmtMoney(income)} in the last minute` },
    { icon: 'play', text: 'The room holds no more. The work goes on.' },
  ];
}
