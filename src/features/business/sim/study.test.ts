// The balance study: what the market is worth to a player who builds a shop for one type of work, to one who only asks more, and to one who
// promotes work the PC cannot do (../BUSINESS.md "The balance study"). Heavy: it plays hours of game time.

import { describe, expect, it } from 'vitest';
import * as kit from './testkit';

const SEEDS = [1, 2];
/** Minutes before the count starts, and the minutes counted. */
const WARM = 20;
const COUNT = 150;

/** The mean profit a minute of a player over the seeds. */
function profit(level: number, player: kit.Player, pc: { weak?: boolean; fit?: kit.Craft } = {}): number {
  const each = SEEDS.map((seed) => {
    const g = kit.shop(level, { seed, ...pc });
    kit.run(g, WARM);
    const before = g.money;
    kit.run(g, COUNT, player(g));
    return (g.money - before) / COUNT;
  });
  return each.reduce((n, x) => n + x, 0) / each.length;
}

const gainOf = (level: number, craft: kit.Craft): number =>
  profit(level, kit.specialist(craft), { fit: craft }) / profit(level, kit.ignorer);

describe('the market', () => {
  it.each([
    [6, 'maths'],
    [8, 'maths'],
    [8, 'data'],
    [8, 'web'],
  ] as const)(
    'pays a shop that is built and known for one type of work: level %i, %s',
    (level, craft) => {
      const gain = gainOf(level, craft);
      expect(gain).toBeGreaterThan(1.2);
      expect(gain).toBeLessThan(1.75);
    },
    240_000,
  );

  it('pays a campaign alone for the work the PC does best', () => {
    const pc = { fit: 'maths' } as const;
    expect(profit(8, kit.campaigner('maths'), pc)).toBeGreaterThan(1.02 * profit(8, kit.ignorer, pc));
  }, 240_000);

  it.each([6, 9])(
    'pays next to nothing to a shop that asks more of everybody: level %i',
    (level) => {
      expect(profit(level, kit.greedy) / profit(level, kit.ignorer)).toBeLessThan(1.1);
    },
    240_000,
  );

  it.each([5, 7, 9])(
    'costs a player who promotes work the PC cannot do: level %i',
    (level) => {
      const pc = { weak: true };
      expect(profit(level, kit.blunderer, pc)).toBeLessThan(profit(level, kit.ignorer, pc));
    },
    240_000,
  );
});
