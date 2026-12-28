import { describe, expect, it } from 'vitest';
import type { DeviceSnap, Snapshot } from '@/worker/game/game';
import { powerSay, usesOf } from './powerModel';

const power = (totalW: number, budgetW: number): Snapshot['power'] => ({
  totalW,
  budgetW,
  psuFactor: 1,
  off: false,
  tripped: false,
});
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the model reads only the kind and the watts
const part = (kind: string, powerW: number): DeviceSnap => ({ kind, powerW }) as DeviceSnap;

describe('the Power tab', () => {
  it('says how much this machine can still use', () => {
    expect(powerSay({ bill: null, power: power(100, 250), powered: true }, null)).toMatchObject({
      tone: 'ok',
      text: 'This machine can use 150 W more.',
      go: null,
    });
  });

  it('a full supply leads to the shop, but not while the machine is off', () => {
    const full = { bill: null, power: power(240, 250), powered: true };
    expect(powerSay(full, null)).toMatchObject({ tone: 'warn', go: { to: 'psu' } });
    expect(powerSay({ ...full, powered: false }, null).tone).toBe('ok');
  });

  it('adds up the parts of a kind and keeps the small ones in one line', () => {
    const uses = usesOf({
      devices: [part('ram', 1), part('gpu', 40), part('cpu', 50), part('gpu', 40)],
      power: power(140, 250),
    });
    expect(uses.map((u) => [u.name, u.watts])).toStrictEqual([
      ['Graphics cards', 80],
      ['Processor', 50],
      ['The board and the rest', 10],
    ]);
  });
});
