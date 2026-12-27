// The balance study: what the market is worth to a player who uses it well, and to one who promotes work the PC cannot do (../BUSINESS.md
// "The balance study"). Heavy: it plays hours of game time.

import { describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { blunderer, run, shop, specialist } from './testkit';

const SEEDS = [1, 2];
/** Minutes before the count starts, and the minutes counted. */
const WARM = 30;
const COUNT = 250;

type Player = (g: Game) => (minute: number) => void;
/** A player who never opens the laptop. */
const ignorer: Player = () => () => {
  /* does nothing */
};

/** The mean profit a minute of a player over the seeds. */
function profit(level: number, player: Player, weak = false): number {
  const each = SEEDS.map((seed) => {
    const g = shop(level, { seed, weak });
    run(g, WARM);
    const before = g.money;
    run(g, COUNT, player(g));
    return (g.money - before) / COUNT;
  });
  return each.reduce((n, x) => n + x, 0) / each.length;
}

describe.each([5, 6, 7, 8, 9, 10])('the market at level %i', (level) => {
  it('pays a player who promotes the right work, within bounds', () => {
    const gain = profit(level, specialist) / profit(level, ignorer);
    expect(gain).toBeGreaterThan(1.12);
    expect(gain).toBeLessThan(1.5);
  }, 240_000);

  it('costs a player who promotes work the PC cannot do', () => {
    expect(profit(level, blunderer, true)).toBeLessThan(profit(level, ignorer, true));
  }, 240_000);
});
