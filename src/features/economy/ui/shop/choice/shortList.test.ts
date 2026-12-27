// The short list of the shop: about five parts, never without one that the player has or that the game asks for, and the player is told what is not shown.
import { beforeAll, describe, expect, it } from 'vitest';
import { LEVELS } from '@/features/economy/sim/levels';
import type * as gameTypes from '@/worker/game/game';
import { Game } from '@/worker/game/game';
import { goalParts } from '../../progress/leveluiGoal';
import type { LadderStep } from '../pickerTypes';
import { shopFor } from '../shopdata';
import type * as shopDataTypes from '../shopdata';
import { workOf } from './facts';
import { listView } from './listView';
import { hiddenWords, shortList } from './shortList';
import type * as shortListTypes from './shortList';

/** A PC of its level with these parts in place of its first ones. */
function pc(level: number, parts: readonly string[]): gameTypes.Snapshot {
  const g = new Game({ seed: 3, preassembled: true, startLevel: level });
  g.money = 1e7;
  g.biz.clientBase = LEVELS[level - 1]?.threshold ?? 0;
  g.powerButton(); // (off: parts go in only then)
  for (const id of parts) {
    const kept = g.inventory.find((x) => x.spec === id)?.id,
      bought = kept === undefined ? g.purchase(id) : null;
    g.install(kept ?? (bought?.ok === true ? bought.invId : ''));
  }
  return g.snapshot();
}

const itemsOf = (s: gameTypes.Snapshot, kind: shopDataTypes.ShopKind, side: 'pc' | 'server' = 'pc'): LadderStep[] =>
  shopFor(s, side).find((x) => x.kind === kind)?.items ?? [];

function askFor(
  s: gameTypes.Snapshot,
  kind: shopDataTypes.ShopKind,
  asked: readonly string[] = [],
): shortListTypes.ShortAsk {
  return { s, work: workOf(s, true), items: itemsOf(s, kind), asked: new Set(asked), here: true };
}
const ids = (list: readonly LadderStep[]): string[] => list.map((x) => x.specId);

describe('the short list of the shop', () => {
  let nine: gameTypes.Snapshot, sixteen: gameTypes.Snapshot;
  beforeAll(() => {
    nine = pc(9, ['case2', 'board2', 'psu2', 'cpu3', 'ram2']);
    sixteen = pc(16, ['case3', 'board3', 'psu3', 'cpu5s', 'ram5']);
  });

  it('is about five long at each level, and says how many parts are not in it', () => {
    for (const s of [pc(1, []), nine, sixteen]) {
      for (const { kind, items } of shopFor(s, 'pc')) {
        const list = shortList(askFor(s, kind, goalParts(s.level))),
          told = Object.values(list.hidden).reduce((a, b) => a + b, 0);
        expect(list.shown.length).toBeLessThanOrEqual(6);
        expect({ kind, all: list.shown.length + list.count }).toStrictEqual({ kind, all: items.length });
        expect({ kind, told }).toStrictEqual({ kind, told: list.count });
      }
    }
  });

  it('keeps the fitted part, and each part that a guide step or the goal of the level asks for', () => {
    const asked = ['cpu0', 'cpu4w'],
      list = shortList(askFor(nine, 'cpu', asked)),
      goal = goalParts(nine.level),
      sold = shopFor(nine, 'pc'),
      onSale = new Set(sold.flatMap((x) => ids(x.items))),
      shown = sold.flatMap(({ kind }) => {
        const short = shortList(askFor(nine, kind, goal));
        return ids(short.shown);
      });
    expect(ids(list.shown)).toStrictEqual(expect.arrayContaining(['cpu3', ...asked]));
    expect(shown).toStrictEqual(expect.arrayContaining(goal.filter((id) => onSale.has(id))));
  });

  it('puts away what the fitted part does as well, and shows the ones that differ', () => {
    const list = shortList(askFor(nine, 'cpu')),
      shown = ids(list.shown);
    expect(shown).not.toContain('cpu1');
    expect(shown).toStrictEqual(expect.arrayContaining(['cpu3', 'cpu2d', 'cpu2f']));
    expect(list.hidden.yours).toBeGreaterThan(0);
    expect(hiddenWords(list.hidden)).toContain('no more than yours');
    const memory = shortList(askFor(sixteen, 'ram'));
    expect(ids(memory.shown)).toStrictEqual(['ram0', 'ram5']); // (both are fitted)
  });

  it('does not compare fans of two sizes', () => {
    const list = shortList(askFor(sixteen, 'fan'));
    expect(new Set(ids(list.shown).map((id) => id.replace(/x$/u, ''))).size).toBeGreaterThan(1);
  });

  it('a short category hides nothing', () => {
    expect(shortList(askFor(nine, 'board'))).toMatchObject({ count: 0 });
  });
});

const view = (s: gameTypes.Snapshot, o: Partial<Parameters<typeof listView>[0]> = {}) =>
  listView({ ...askFor(s, 'cpu'), maker: null, onlyFits: false, showAll: false, ...o });

describe('the list on the screen', () => {
  it('speaks of makers only when a second one sells something', () => {
    expect(view(pc(5, [])).makers).toStrictEqual([]);
    expect(view(pc(10, [])).makers.map((x) => x.id)).toStrictEqual(['axiom', 'tsugi']);
    expect(view(pc(11, [])).makers.map((x) => x.id)).toStrictEqual(expect.arrayContaining(['axiom', 'hanabi']));
    expect(view(pc(11, [])).makers.map((x) => x.id)).not.toContain('suzume'); // (its first part comes at level 13)
  });

  it('one maker shows all its few parts, and the switch shows the whole category', () => {
    const s = pc(11, []);
    expect(view(s, { maker: 'hanabi' }).groups.flatMap((g) => ids(g.tiles))).toStrictEqual(['cpu4h']);
    expect(view(s, { showAll: true }).groups.flatMap((g) => g.tiles)).toHaveLength(itemsOf(s, 'cpu').length);
  });

  it('"Works in my PC" leaves out what the regulator cannot feed', () => {
    const s = pc(9, ['case2', 'board2', 'psu2', 'cpu3']),
      all = view(s, { showAll: true }),
      fit = view(s, { showAll: true, onlyFits: true });
    const has = (v: ReturnType<typeof view>, id: string): boolean => v.groups.some((g) => ids(g.tiles).includes(id));
    expect([has(all, 'cpu2d'), has(fit, 'cpu2d')]).toStrictEqual([true, false]);
    expect([has(fit, 'cpu3'), has(fit, 'cpu3z')]).toStrictEqual([true, true]);
    expect(all.misfits).toBeGreaterThan(0);
  });
});
