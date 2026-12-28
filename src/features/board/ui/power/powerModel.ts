// The Power tab in numbers: what uses the power of this machine, and the line that says if there is enough. Pure.
import type { Snapshot } from '@/worker/game/game';
import type { SnapSite } from '@/worker/game/typesSite';
import { fmtMoney } from '@/core/ui/logic';
import { fmtWatts } from '@/features/site/ui/roomWords';
import { stateOf } from '@/features/site/ui/roomPowerModel';
import type { PickerKind } from '@/features/economy/ui/shop/pickerTypes';

interface PowerSay {
  tone: 'ok' | 'warn' | 'bad';
  head: string;
  text: string;
  go: { label: string; to: 'room' | PickerKind } | null;
}

const ROOM = { label: 'Open Room power', to: 'room' } as const;

function ofBill({ bill }: Pick<Snapshot, 'bill'>): PowerSay | null {
  if (bill?.cut === true) {
    return {
      tone: 'bad',
      head: 'The wall has no power: the bill is not paid.',
      text: 'The game pays it as soon as you have the money. Then start the machine again.',
      go: null,
    };
  }
  return bill && bill.unpaid > 0
    ? {
        tone: 'warn',
        head: `You could not pay the bill of ${fmtMoney(bill.unpaid)}.`,
        text: 'Earn the money soon, or the wall loses its power.',
        go: null,
      }
    : null;
}

/** The weakest link of the power, from the bill to the supply of the machine. */
export function powerSay(s: Pick<Snapshot, 'bill' | 'power' | 'powered'>, site: SnapSite | null): PowerSay {
  const wrong = ofBill(s);
  if (wrong) {
    return wrong;
  }
  const { totalW, budgetW } = s.power,
    left = budgetW - totalW;
  if (budgetW <= 0) {
    return {
      tone: 'warn',
      head: 'This machine has no power supply.',
      text: 'Take one from your parts and put it in the case.',
      go: null,
    };
  }
  if (s.powered && left < budgetW * 0.1) {
    return {
      tone: left < 0 ? 'bad' : 'warn',
      head: left < 0 ? 'The power supply is too small.' : 'The power supply is nearly full.',
      text: 'A bigger one gives room for more parts.',
      go: { label: 'Get a bigger supply', to: 'psu' },
    };
  }
  const hard = site?.power.circuits.find((c) => c.owned && stateOf(c, site.power.cut).tone !== 'ok');
  if (site && hard) {
    const { tone, word, say } = stateOf(hard, site.power.cut);
    return { tone, head: `${hard.name}: ${word.charAt(0).toLowerCase()}${word.slice(1)}.`, text: say, go: ROOM };
  }
  return {
    tone: 'ok',
    head: 'There is enough power.',
    text: `This machine can use ${fmtWatts(left)} more.`,
    go: null,
  };
}

export interface Use {
  kind: string;
  name: string;
  watts: number;
}

const NAMES: Record<string, string> = {
  cpu: 'Processor',
  gpu: 'Graphics cards',
  npu: 'AI cards',
  ram: 'Memory',
  storage: 'Drives',
  nic: 'Network cards',
  cooler: 'Fans and cooler',
  fan: 'Fans and cooler',
};

/** What the parts use, the hungriest first; the small ones are one line. */
export function usesOf({ devices, power }: Pick<Snapshot, 'devices' | 'power'>): Use[] {
  const sum = new Map<string, number>();
  for (const d of devices) {
    const name = NAMES[d.kind];
    if (name !== undefined && d.powerW > 0) {
      sum.set(name, (sum.get(name) ?? 0) + d.powerW);
    }
  }
  const big = [...sum].filter(([, w]) => w >= power.totalW * 0.03).toSorted((a, b) => b[1] - a[1]),
    rest = power.totalW - big.reduce((n, [, w]) => n + w, 0),
    uses = big.map(([name, watts]) => ({ kind: name, name, watts }));
  return rest >= 0.5 ? [...uses, { kind: 'rest', name: 'The board and the rest', watts: rest }] : uses;
}
