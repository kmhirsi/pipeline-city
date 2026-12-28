import { assert, describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { serverRig } from '@/worker/game/server.testkit';
import { fitPlan, fitWord, fitWordShort, ownOf, ownWords, waitsForOff } from './own';

const game = (): Game =>
  new Game({ seed: 3, sandbox: true, preassembled: true, maxed: false, economy: { levelGating: false } });
/** Buys a part and puts it in. */
const give = (g: Game, spec: string): void => {
  g.purchase(spec);
  const s = g.snapshot();
  g.fitParts(fitPlan(s, ownOf(s, spec).spare)?.parts ?? []);
};
/** The plan for the parts of one spec that lie in Parts, in words. */
const word = (g: Game, spec: string): string => {
  const s = g.snapshot(),
    plan = fitPlan(s, ownOf(s, spec).spare);
  return plan === null ? 'nothing' : `${fitWord(plan)}${plan.isDown ? ' (down)' : ''}`;
};

describe('a part that waits until the server is off', () => {
  it('is memory while the server runs, not a drive, and nothing once it is off', () => {
    const g = serverRig(),
      waits = (): string[] =>
        g
          .snapshot()
          .inventory.filter((x) => waitsForOff(x))
          .map((x) => x.spec);
    g.inventory.push({ id: 'a', spec: 'ram3' }, { id: 'b', spec: 'ssd1' }, { id: 'c', spec: 'cooler0' });
    expect(waits()).toStrictEqual(['ram3']);
    g.powerButton();
    expect(waits()).toStrictEqual([]);
  });
});

describe('what one press on Fit does', () => {
  it('is short on a tile: the name of the part that comes out would be cut off', () => {
    const parts = [{ invId: 'a' }];
    expect(fitWordShort({ parts, out: 'Server PSU 500 W', isDown: false })).toBe('Swap it in');
    expect(fitWordShort({ parts, out: null, isDown: false })).toBe('Fit it');
  });

  it('takes the place of the lowest part when no place is free, and says so', () => {
    const g = game();
    g.purchase('ram2');
    expect(word(g, 'ram2')).toMatch(/^Swap for /u);
  });

  it('takes the place of the supply that wears out, not of the good one, also with an equal part', () => {
    const g = serverRig(),
      worn = g.board.devices.find((d) => d.slot === 'psu-bay1');
    assert(worn);
    g.inventory.push({ id: 'a', spec: 'psus1' }, { id: 'b', spec: 'psus2' });
    expect(word(g, 'psus1')).toBe('nothing');
    worn.worn = 0.5;
    expect([word(g, 'psus1'), word(g, 'psus2')]).toStrictEqual(['Swap for the worn one', 'Swap for the worn one']);
    const s = g.snapshot();
    expect(fitPlan(s, ownOf(s, 'psus2').spare)?.parts).toStrictEqual([{ invId: 'b', slotId: 'psu-bay1' }]);
  });

  it('fills the free places first, as many as there are', () => {
    const g = game();
    give(g, 'case2');
    give(g, 'board2');
    const { open } = ownOf(g.snapshot(), 'ram2');
    g.purchase('ram2', open + 2);
    expect(open).toBeGreaterThan(1);
    expect(word(g, 'ram2')).toBe(`Fit ${open}`);
    expect(ownOf(g.snapshot(), 'ram2').open).toBe(0);
  });

  it('marks a part that is no better than the one it would replace', () => {
    const g = game();
    g.purchase('case0');
    g.purchase('case2');
    expect([word(g, 'case2').endsWith('(down)'), word(g, 'gpu9')]).toStrictEqual([false, 'nothing']);
  });

  it('offers a dearer part of the same tier as a swap, and not the other way', () => {
    const g = game();
    for (const x of ['case3', 'board3', 'psu3', 'cpu3']) {
      give(g, x);
    }
    g.purchase('cpu2d');
    expect(word(g, 'cpu2d')).toBe('Swap for Tiny-5F2');
    give(g, 'cpu2d');
    expect(word(g, 'cpu3')).toBe('Swap for Tiny-5F x2 (down)');
  });
});

describe('the words for what the player has', () => {
  it('names only what there is', () => {
    expect([ownWords(1, 4), ownWords(2, 0), ownWords(0, 1), ownWords(0, 0)]).toStrictEqual([
      '1 fitted · 4 in Parts',
      '2 fitted',
      '1 in Parts',
      '',
    ]);
  });
});
