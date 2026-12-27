import { describe, expect, it } from 'vitest';
import { machineAccount, roomAccount } from '@/core/ui/testdata.fleet';
import type { SnapAirCon, SnapClimate } from '../sim/snapTypes';
import * as model from './airModel';

const climate = (over: Partial<SnapClimate> = {}): SnapClimate => ({ ...roomAccount().climate, ...over });

const unit = (over: Partial<SnapAirCon> = {}): SnapAirCon => ({
  model: 'aircon1',
  name: 'Split air conditioner',
  on: true,
  live: true,
  targetC: 25,
  circuit: 'room',
  coolingW: 1000,
  drawW: 290,
  maxW: 3500,
  gain: 3.7,
  ...over,
});

describe('the state of the air', () => {
  it.each([
    [{}, 'ok', 'Normal'],
    [{ airC: 22 }, 'ok', 'Cool'],
    [{ airC: 27, heatW: 2000 }, 'warn', 'Gets warmer'],
    [{ airC: 27.6, heatW: 2000, airCon: unit({ targetC: 28 }) }, 'ok', 'Warm'],
    [{ airC: 31 }, 'warn', 'Hot room'],
    [{ airC: 36 }, 'bad', 'Hot room'],
    [{ airC: 30, airCon: unit({ coolingW: 3500 }) }, 'warn', 'At its limit'],
    [{ airC: 30, airCon: unit({ live: false, coolingW: 0 }) }, 'bad', 'No cooling'],
  ] as const)('%o: %s, %s', (over, tone, word) => {
    expect(model.airState(climate(over))).toMatchObject({ tone, word });
  });
});

describe('the heat', () => {
  it('goes out through the building and the unit, and the rest warms the room', () => {
    const parts = model.heatParts(climate({ heatW: 4000, warmingW: 1000, airCon: unit({ coolingW: 1500 }) }));
    expect(parts.map((p) => [p.id, p.watts])).toStrictEqual([
      ['building', 1500],
      ['air', 1500],
      ['left', 1000],
    ]);
    expect(parts.reduce((sum, p) => sum + p.share, 0)).toBeCloseTo(1, 9);
  });

  it('says where the temperature goes', () => {
    expect(model.trendOf(climate({ settlesC: 25.2 }))).toBe('It stays at about 25 °C.');
    expect(model.trendOf(climate({ perMinuteC: 0.42, settlesC: 34 }))).toBe(
      'It gets warmer by 0.4 °C a minute, up to 34 °C.',
    );
    expect(model.trendOf(climate({ airC: 30, perMinuteC: -0.2 }))).toContain('down to 25 °C');
  });
});

const costs = (heatW: number) => model.targetCosts(climate({ heatW }), unit());

describe('what a target costs', () => {
  it('is less for each degree more, and marks what is hot or out of reach', () => {
    const all = costs(3600);
    expect(all.map((c) => c.drawW)).toStrictEqual(all.map((c) => c.drawW).toSorted((a, b) => b - a));
    expect([all[0]?.kind, all[7]?.kind, all.at(-1)?.kind]).toStrictEqual(['over', 'ok', 'hot']);
  });

  it('says what the player gets for the other choice', () => {
    expect(model.tradeText(costs(3000), 25)).toMatch(/28 °C takes \d+ W less, but each part gets 3 °C hotter/u);
    expect(model.tradeText(costs(3000), 28)).toMatch(/W less than 25 °C. Each part is 3 °C hotter/u);
    expect(model.tradeText(costs(3600), 18)).toContain('The coldest that this unit can hold now is 22 °C');
    expect(model.tradeText(costs(600), 25)).toContain('little heat to move');
  });
});

describe('a machine that heat slows', () => {
  const hot = machineAccount({ name: 'Server 1', warnings: [{ kind: 'hot', text: '' }] });

  it('blames the room only when the room is hot', () => {
    expect(model.slowedText(climate(), [machineAccount()])).toBeNull();
    expect(model.slowedText(climate({ airC: 33 }), [machineAccount(), hot])).toContain(
      'Server 1. The room is 8 °C over',
    );
    expect(model.slowedText(climate(), [hot, { ...hot, name: 'PC 1' }])).toMatch(/Server 1 and PC 1.*not the reason/u);
  });
});
