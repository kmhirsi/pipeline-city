import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { Trade } from './trade';
import { checkBusiness, restoreBusiness, saveBusiness } from './businessSave';
import { MINUTE, REP } from './config';

/** A level 6 shop with a price, a campaign and some history. */
function trading(): Game {
  const g = new Game({ seed: 4, preassembled: true, startLevel: 6, economy: { startMoney: 5000 } });
  for (let i = 0; i < 8 * MINUTE; i++) {
    g.advanceBaseTick();
  }
  g.setPrice('everyday', 'premium');
  g.promote({ type: 'everyday', budget: 1 });
  for (let i = 0; i < 5 * MINUTE; i++) {
    g.advanceBaseTick();
  }
  return g;
}

// oxlint-disable-next-line unicorn/prefer-structured-clone -- the trip through a file's text is what is tested
const asFile = (g: Game): unknown => JSON.parse(JSON.stringify(g.toSave()));

describe('the business in a save', () => {
  it('the business comes back as it was, with its place in its stream', () => {
    const g = trading();
    const back = Game.fromSave(asFile(g));
    expect(back.trade.s).toStrictEqual(g.trade.s);
    expect(back.trade.rng.getState()).toBe(g.trade.rng.getState());
    expect(back.trade.s.campaigns[0]?.type).toBe('everyday');
  });

  it('a shop below level 4 writes nothing, and a save without the block opens a fresh market', () => {
    const g = new Game({ seed: 4, preassembled: true });
    for (let i = 0; i < 50; i++) {
      g.advanceBaseTick();
    }
    expect(g.toSave().business).toBeUndefined();
    expect(Game.fromSave(asFile(g)).trade.s.opened).toBeNull();
  });

  it('a damaged block is read field by field', () => {
    const g = trading();
    const { business } = saveBusiness(g.trade);
    const state = {
      ...business?.state,
      types: { web: { rep: 1e9, price: 'free', demand: 'x' } },
      campaigns: [null, { type: 'nobody' }, { type: 'web', budget: 3, over: true }],
      news: [{ type: 'web', at: 5, mul: 400, text: 'x' }],
      rows: [{ income: [1, 'a'] }],
    };
    const b = new Trade(1);
    restoreBusiness(b, { state, rng: 'no' });
    expect(b.s.types.web).toMatchObject({ rep: REP.max, price: 'normal', demand: 1 });
    expect(b.s.campaigns).toHaveLength(1);
    expect(b.s.news).toHaveLength(0);
    expect(b.s.rows[0]?.income).toStrictEqual([1, 0, 0, 0, 0, 0]);
  });

  it('a campaign with a length and the budget that is gone goes on until its end', () => {
    const g = trading();
    const { business } = saveBusiness(g.trade);
    const old = {
      id: 7,
      type: 'web',
      budget: 12,
      power: 0.12,
      start: 60,
      end: 2400,
      over: false,
      spent: 30,
      brought: 44,
    };
    const b = new Trade(1);
    restoreBusiness(b, { state: { ...business?.state, campaigns: [old] }, rng: 1 });
    expect(b.s.campaigns[0]).toMatchObject({ budget: 12, power: 0.12, end: 2400, over: false, before: null });
  });

  it('a block that is not a block is refused', () => {
    expect(() => {
      checkBusiness(3);
    }).toThrow('business');
    expect(() => {
      checkBusiness(void 0);
    }).not.toThrow();
  });
});
