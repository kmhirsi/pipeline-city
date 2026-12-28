import { describe, expect, it } from 'vitest';
import type { HeatAdvice, HeatCause } from '../../sim/heat/types';
import { fixLabel, promiseOf, whyOf } from './heatWords';

const buy = (cause: HeatCause, best = false): HeatAdvice => ({ cause, best, fix: { do: 'shop', id: 'x', slot: 'y' } });

describe('the words of an advice', () => {
  it('say what holds the heat back and what helps', () => {
    expect([whyOf(buy('radiator'), 'cpu'), fixLabel(buy('radiator'), 'cpu')]).toStrictEqual([
      'The radiator is the limit',
      'Bigger radiator',
    ]);
    expect([whyOf(buy('sink'), 'vrm'), fixLabel(buy('sink'), 'vrm')]).toStrictEqual([
      'The heatsink is the limit',
      'Better heatsink',
    ]);
  });

  it('say that the best one is fitted, and what else helps', () => {
    const best: HeatAdvice = { cause: 'sink', best: true, fix: { do: 'clock', id: 'dev1' } };
    expect([whyOf(best, 'cpu'), fixLabel(best, 'cpu')]).toStrictEqual(['The best cooler is fitted', 'Lower the clock']);
    expect(fixLabel({ ...best, fix: null }, 'cpu')).toBeNull();
  });

  it('say which fan a bare cooler takes', () => {
    const fix = { do: 'shop', id: 'fan120', slot: 'cooler0.fan0' } as const,
      bare: HeatAdvice = { cause: 'no-fan', best: false, fix };
    expect(whyOf(bare, 'cpu')).toBe('The cooler has no fan: it takes one of 120 mm');
    expect(whyOf({ ...bare, fix: { ...fix, slot: 'front2' } }, 'cpu')).toBe('A fan is missing');
  });

  const cpu = { kind: 'cpu', limitC: 70 } as const;

  it('promise a temperature only when the sim gave one', () => {
    expect(promiseOf(buy('radiator'), cpu, 52)).toBe('With a bigger one, the processor stays near 52° at full load.');
    expect(promiseOf(buy('air'), { kind: 'npu', limitC: 80 }, 60)).toBe(
      'With one more fan, the AI card stays near 60° at full load.',
    );
    expect(promiseOf(buy('radiator'), cpu, null)).toBeNull();
    expect(promiseOf(buy('room'), cpu, 52)).toBeNull();
    expect(promiseOf(buy('radiator', true), cpu, 52)).toBeNull();
  });

  it('say it when the part is still too hot after the fix', () => {
    expect(promiseOf(buy('air'), { kind: 'ram', limitC: 75 }, 77)).toBe(
      'With one more fan, the memory still goes to 77° at full load.',
    );
  });
});
