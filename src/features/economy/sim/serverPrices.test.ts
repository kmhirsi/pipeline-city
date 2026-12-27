// The price rule of a server's parts (docs/SERVER_RACK.md "What a step costs, and when it pays"): a step costs 20 to 60 minutes of play of what it brings.
import { describe, expect, it } from 'vitest';
import { offerPrice, SELL_RATE } from './economy';
import { RACK_OFFERS } from './machineOffers';

const PAYS = { min: 20, max: 60 };
const priceOf = (id: string): number => offerPrice(id) ?? RACK_OFFERS.find((o) => o.id === id)?.price ?? 0;
/** What it costs to put `id` in the place of `old`, which is sold. */
const step = (id: string, old?: string): number =>
  priceOf(id) - (old === undefined ? 0 : Math.floor(priceOf(old) * SELL_RATE));

/** Measured: what one server brings more for the step, dollars a minute of play (240 ticks), at the level that the step is taken at. */
const STEPS = [
  { what: 'cpus2 for cpus1, level 15', cost: step('cpus2', 'cpus1'), brings: 1460 },
  { what: 'cpus3 for cpus1, level 16', cost: step('cpus3', 'cpus1'), brings: 2190 },
  { what: 'cpus3 for cpus2, level 16', cost: step('cpus3', 'cpus2'), brings: 1410 },
  { what: 'a second cpus1, level 16', cost: priceOf('cpus1') + priceOf('heats1'), brings: 2650 },
  {
    what: 'a short server with cpus1, two sticks, a drive and OS 3, level 16',
    cost: priceOf('server1') + 2 * priceOf('ram3') + priceOf('ssd1') + priceOf('os3'),
    brings: 3450,
  },
  {
    what: 'a deep server with both cards and not a short one, level 16',
    cost: priceOf('server2') - priceOf('server1') + priceOf('gpus1') + priceOf('npus1'),
    brings: 5200,
  },
];

describe('a step up the ladder of the servers', () => {
  it.each(STEPS)('$what pays back in 20 to 60 minutes', ({ cost, brings }) => {
    expect(cost / brings).toBeGreaterThanOrEqual(PAYS.min);
    expect(cost / brings).toBeLessThanOrEqual(PAYS.max);
  });

  it('two small processors cost about what the big one does, so the socket and the watts decide', () => {
    const two = 2 * priceOf('cpus1') + priceOf('heats1');
    expect(two / priceOf('cpus3')).toBeCloseTo(1, 1);
  });

  it('the second tier of a card brings no more money, so it costs a twentieth more than the first', () => {
    expect(priceOf('gpus2') / priceOf('gpus1')).toBeCloseTo(1.05, 2);
    expect(priceOf('npus2') / priceOf('npus1')).toBeCloseTo(1.05, 2);
  });

  it('a server costs more than the parts of its kit are sold for', () => {
    for (const o of RACK_OFFERS.filter((x) => x.kit.length > 0)) {
      const parts = o.kit.reduce((s, id) => s + Math.floor(priceOf(id) * SELL_RATE), 0);
      expect(o.price).toBeGreaterThan(parts);
    }
  });
});
