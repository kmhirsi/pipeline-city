import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { BuildLayout } from '@/features/board/sim/buildspecs';
import { purchasesOf } from '@/worker/game/snapshotPlayer';
import { netRig } from '@/worker/game/testkit';
import { DELIVERY, LOW_PC, SECOND_PC } from '../../sim/machineOffers';
import { planCopy } from '../../sim/copyPlan';
import { PC_BUILDS } from '../../sim/newPc/pcRecipes';
import { optionsOf, rowsOf } from './pcRows';
import type * as rows from './pcRows';

const stockAt = (level: number, parts: string[] = []): rows.PcStock => {
  const g = netRig('ssd1');
  g.cfg.levelGating = true;
  g.biz.lvl = level;
  return { purchases: purchasesOf(g), parts };
};
const ALL = stockAt(16);

/** One choice of a row, for a player with this stock. */
const choice =
  (stock: rows.PcStock) =>
  (layout: BuildLayout, row: rows.RowId, key: string): rows.PcOption =>
    must(
      optionsOf(layout, row, stock).find((o) => o.key === key),
      `${row} ${key}`,
    );
const option = choice(ALL);
const BEST = must(PC_BUILDS[0], 'the best build');

describe('the rows of the new PC', () => {
  it('name each part, and their prices are the price of the PC', () => {
    const list = rowsOf(LOW_PC, ALL);
    expect(list.map((r) => r.id)).toStrictEqual([
      'case',
      'board',
      'cpu',
      'cooler',
      'ram',
      'psu',
      'storage',
      'os',
      'gpu',
    ]);
    expect(list.at(0)?.name).toMatch(/, 2 fans$/u);
    expect(list.at(-1)).toMatchObject({ name: 'None', price: 0, owned: false });
    expect(list.reduce((sum, r) => sum + r.price, DELIVERY)).toBe(SECOND_PC.price);
  });

  it('take each part from Parts one time only', () => {
    const parts = ['cpu2', 'fan92'],
      list = rowsOf(LOW_PC, { ...ALL, parts });
    expect(list.filter((r) => r.owned).map((r) => r.id)).toStrictEqual(['cpu']);
    const { total } = planCopy({ layout: LOW_PC, purchases: ALL.purchases, parts, money: 0 });
    expect(list.reduce((sum, r) => sum + r.price, DELIVERY)).toBe(total);
  });
});

describe('what else can stand in a row', () => {
  it('has what is there now, picked, with the same price as its row', () => {
    for (const layout of PC_BUILDS) {
      for (const row of rowsOf(layout, ALL)) {
        const picked = optionsOf(layout, row.id, ALL).filter((o) => o.picked);
        expect(picked).toMatchObject([{ name: row.name, price: row.price, why: null }]);
      }
    }
  });

  it('refuses what does not go with the other parts, and says why', () => {
    expect(option(LOW_PC, 'board', 'board3').why).toMatch(/is too small for the/u);
    expect(option(LOW_PC, 'cpu', 'cpu3').why).toBe('the processor needs a better board');
    expect(option(LOW_PC, 'cpu', 'cpu5s').why).toBe('the parts need a bigger power supply');
    expect(option(LOW_PC, 'psu', 'psu2').why).toBe('this board has no ATX+ power supply bay for PSU 250 W');
    expect(option(LOW_PC, 'os', 'os3').why).toMatch(/needs 256K of memory$/u);
    expect(option(LOW_PC, 'board', 'board0').why).toMatch(/has no network jack$/u);
    expect(option(LOW_PC, 'storage', 'nvme2').why).not.toBeNull();
  });

  it('refuses what the level does not open, but for a part that the player has', () => {
    const at10 = stockAt(10);
    expect(choice(at10)(LOW_PC, 'ram', 'ram4').why).toBe('from level 11');
    expect(choice({ ...at10, parts: ['ram4'] })(LOW_PC, 'ram', 'ram4').why).not.toBe('from level 11');
    expect(choice({ ...at10, parts: ['ram4'] })(LOW_PC, 'ram', 'ram4+ram4').why).toBe('from level 11');
  });

  it('sells no server part and no second-hand part', () => {
    const keys = (['board', 'cpu', 'psu', 'storage', 'ram'] as const).flatMap((r) =>
      optionsOf(BEST, r, ALL).map((o) => o.key),
    );
    expect(keys.filter((k) => /^(?:cpus|psus|board[45])|u$/u.test(k))).toStrictEqual([]);
    expect(choice({ ...ALL, parts: ['cpu3u'] })(LOW_PC, 'cpu', 'cpu3u').owned).toBe(true);
  });

  it('gives a bigger case its own fans, and a cooler the fans that it needs', () => {
    const big = option(LOW_PC, 'case', 'case3');
    expect(big.why).toBeNull();
    expect(big.layout?.parts.filter((p) => p.spec === 'fan140').map((p) => p.slot)).toStrictEqual(['front0', 'front1']);
    const liquid = option(BEST, 'cooler', 'cooler2+rad1').layout;
    expect(liquid?.parts.map((p) => p.slot)).toStrictEqual(expect.arrayContaining(['rad-top', 'top0', 'top1']));
    const air = option(LOW_PC, 'cooler', 'cooler2k');
    expect(air.name).toMatch(/fans?$/u);
  });

  it('takes the graphics card out again', () => {
    const none = must(PC_BUILDS.at(-3), 'a build'),
      card = option(none, 'gpu', 'gpu1');
    expect(card.why).toBeNull();
    expect(option(must(card.layout, 'a PC'), 'gpu', 'none').layout?.parts.some((p) => p.spec === 'gpu1')).toBe(false);
  });
});
