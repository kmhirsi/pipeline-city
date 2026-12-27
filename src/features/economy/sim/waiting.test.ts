// The wait that lowers the reputation of a business with several machines (GAME.md "One late client among many machines").
import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import type { Key } from '@/worker/game/internal';
import { econ } from '@/worker/game/testkit';
import { must } from '@/core/sim/must';

const LATE = 500;

/** A business with `n` PCs and one web client who has waited for `LATE` ticks: at the second PC, or in the tray where every machine could take his job. */
function late(startLevel: number, n: number, where: 'machine' | 'tray' = 'machine'): Game {
  const g = new Game({ seed: 4, preassembled: true, startLevel, economy: econ() });
  for (let id = 2; id <= n; id++) {
    Game.join(g.biz, { id, kind: 'pc', name: `PC ${id}` });
  }
  g.progress.poweredOn = true;
  g.runnable = () => true;
  g.enqueue({ template: 'web.page', cls: 'web' });
  const key: Key = must(g.tray.waiting().at(-1), 'the job');
  key.arrival = g.baseTick - LATE;
  const gone = g.tray.waiting().filter((k) => k !== key || where === 'machine');
  for (const k of gone) {
    g.tray.take(k.id);
  }
  if (where === 'machine') {
    must(g.biz.machine(2), 'PC 2').rx.push(key);
  }
  return g;
}

describe('one late client among many machines', () => {
  it('from level 14 the wait is the mean of the machines', () => {
    const usual = late(14, 2).avgTurnaround;
    expect(late(14, 2).serviceTurnaround()).toBeCloseTo((LATE + usual) / 2, 5);
    expect(late(14, 10).serviceTurnaround()).toBeCloseTo((LATE + 9 * usual) / 10, 5);
  });

  it('a job that no machine has taken counts for all of them', () => {
    expect(late(14, 10, 'tray').serviceTurnaround()).toBe(LATE);
  });

  it('under level 14 the longest wait counts alone, as before the rack', () => {
    expect(late(13, 2).serviceTurnaround()).toBe(LATE);
  });
});
