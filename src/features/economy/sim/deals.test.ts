import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { sellValue } from './economy';
import { NEWS_TICKS } from './deals';
import type { FitPart } from '@/worker/protocol';

const rich = (): Game => new Game({ seed: 3, economy: { startMoney: 50_000, levelGating: false }, preassembled: true });
const ram = (g: Game): string[] => g.inventory.filter((i) => i.spec === 'ram2').map((i) => i.id);
const worth = (id: string): number => sellValue(id) ?? 0;
/** An order that puts the parts in the memory slots, from the first one on. */
const intoSlots = (g: Game): FitPart[] => {
  const slots = g.snapshot().slots.filter((x) => x.type === 'dimm');
  return ram(g).map((invId, i) => ({ invId, slotId: slots[i]?.id }));
};
const came = (g: Game): string[] => g.snapshot().cameOut ?? [];
const later = (g: Game): void => {
  for (let i = 0; i < NEWS_TICKS; i++) {
    g.advanceBaseTick();
  }
};

describe('buying several', () => {
  it('takes the money for all of them, or buys none', () => {
    const g = rich(),
      before = g.money,
      one = g.purchase('ram2'),
      price = before - g.money;
    expect(one.ok).toBe(true);
    expect(g.purchase('ram2', 4).ok).toBe(true);
    expect([before - g.money, ram(g).length]).toStrictEqual([price * 5, 5]);
    g.money = price * 3;
    expect(g.purchase('ram2', 4).ok).toBe(false);
    expect([g.money, ram(g).length]).toStrictEqual([price * 3, 5]);
  });

  it('refuses a strange number', () => {
    const g = rich();
    expect([0, -1, 1.5, 1000].map((n) => g.purchase('ram2', n).ok)).toStrictEqual([false, false, false, false]);
  });
});

describe('selling several', () => {
  it('pays for all, or sells none', () => {
    const g = rich();
    g.purchase('ram2', 3);
    const [a = '', b = '', c = ''] = ram(g),
      before = g.money;
    expect(g.sell(a, [b, 'nope']).ok).toBe(false);
    expect(g.sell(a, [b, c, a]).ok).toBe(true);
    expect([g.money - before, ram(g).length]).toStrictEqual([3 * worth('ram2'), 0]);
  });
});

describe('undo', () => {
  it('gives the full price back for an order that lies untouched, once', () => {
    const g = rich(),
      before = g.money;
    g.purchase('ram2', 2);
    expect(g.snapshot().deal).toMatchObject({ kind: 'buy', count: 2, money: before - g.money });
    expect(g.undoDeal().ok).toBe(true);
    expect([g.money, ram(g).length, g.snapshot().deal]).toStrictEqual([before, 0, undefined]);
    expect(g.undoDeal().ok).toBe(false);
  });

  it('brings a sold part back as it was', () => {
    const g = rich();
    g.purchase('ram2');
    const [id = ''] = ram(g),
      before = g.money;
    g.sell(id);
    expect(g.undoDeal().ok).toBe(true);
    expect([g.money, ram(g)]).toStrictEqual([before, [id]]);
  });

  it('ends after some seconds, and when a part of the order is gone', () => {
    const g = rich();
    g.purchase('ram2', 2);
    g.inventory = g.inventory.filter((i) => i.id !== ram(g)[0]);
    expect([g.snapshot().deal, g.undoDeal().ok]).toStrictEqual([undefined, false]);
    g.purchase('ram2');
    later(g);
    expect([g.snapshot().deal, g.undoDeal().ok]).toStrictEqual([undefined, false]);
  });
});

describe('fitting several', () => {
  it('names the parts that came out, until they are sold or old', () => {
    const g = rich();
    g.purchase('ram2', 2);
    expect(g.fitParts(intoSlots(g)).ok).toBe(true);
    const [a, ...more] = came(g);
    expect(a).toBeDefined();
    g.sell(String(a), more);
    expect(g.snapshot().cameOut).toBeUndefined();
  });

  it('switches a machine that is on off and on once', () => {
    const g = rich();
    g.purchase('ram2', 2);
    const wasOn = g.powered;
    g.fitParts(intoSlots(g));
    const between = g.powered;
    for (let t = 0; t < 3; t++) {
      g.advanceBaseTick();
    }
    const offs = g.log.filter((l) => l.text === 'powered off');
    expect([wasOn, between, g.powered, offs.length]).toStrictEqual([true, false, true, 1]);
  });
});
