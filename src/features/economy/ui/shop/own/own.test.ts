import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { fitPlan, fitWord, ownOf, ownWords } from './own';

const game = (): Game =>
  new Game({ seed: 3, sandbox: true, preassembled: true, maxed: false, economy: { levelGating: false } });
/** Buys a part and puts it in. */
const give = (g: Game, spec: string): void => {
  g.purchase(spec);
  g.fitParts(g.inventory.filter((x) => x.spec === spec).map((x) => ({ invId: x.id })));
};
/** The plan for the parts of one spec that lie in Parts, in words. */
const word = (g: Game, spec: string): string => {
  const s = g.snapshot(),
    plan = fitPlan(s, ownOf(s, spec).spare);
  return plan === null ? 'nothing' : `${fitWord(plan)}${plan.isDown ? ' (down)' : ''}`;
};

describe('what one press on Fit does', () => {
  it('takes the place of the lowest part when no place is free, and says so', () => {
    const g = game();
    g.purchase('ram2');
    expect(word(g, 'ram2')).toMatch(/^Swap for /u);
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
