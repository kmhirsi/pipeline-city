// A second-hand part works like a new one, wears evenly while the machine is on, and runs at half speed at its end (usedParts.ts, usedCare.ts).
import { assert, beforeEach, describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { parseSave } from '@/worker/game/save';
import { ticks } from '@/worker/game/server.testkit';
import { rig } from '@/worker/game/testkit';
import { getSpec } from '..';
import { usedSnap } from '../usedParts';

const LIFE = getSpec('cpu3u')?.used?.ticks ?? 0;

let g: Game;
const cpu = (of = g): Game['board']['devices'][number] => {
  const d = of.board.devices.find((x) => x.slot === 'cpu0');
  assert.exists(d);
  return d;
};
const run = (n: number): void => {
  ticks(g, n);
};
/** The game after a trip through a save. */
function reload(of: Game): Game {
  const save = structuredClone(of.toSave());
  return Game.fromSave(parseSave(save));
}
/** The same part, with this many ticks to work. */
const leave = (left: number): void => {
  cpu().condition = (0.4 * left) / LIFE;
};
const clockNow = (): number => g.snapshot().devices.find((d) => d.slot === 'cpu0')?.effectiveClock ?? 0;

beforeEach(() => {
  g = rig('ssd1', { cpu: 'cpu3u' });
  g.powerButton();
});

describe('the wear of a second-hand part', () => {
  it('is even, and only while the machine is on', () => {
    run(60);
    expect(usedSnap(cpu())?.ticks).toBe(LIFE - 60);
    g.powerButton();
    run(60);
    expect(usedSnap(cpu())?.ticks).toBe(LIFE - 60);
  });

  it('ends at half speed: the part goes on and does not burn', () => {
    run(5);
    const before = clockNow();
    leave(3);
    run(3);
    expect(cpu().condition).toBe(0);
    expect(cpu().burnt).toBeUndefined();
    run(5);
    expect(g.powered).toBe(true);
    expect(clockNow() / before).toBeCloseTo(0.5, 1);
  });

  it('stays with the part on the shelf and in a save, and takes from its price', () => {
    run(5);
    g.powerButton();
    leave(LIFE / 2);
    expect(g.uninstall(cpu().id).ok).toBe(true);
    const spare = g.inventorySnap().find((x) => x.spec === 'cpu3u');
    assert.exists(spare);
    expect(spare.used?.ticks).toBe(LIFE / 2);
    expect(spare.sellPrice).toBe(5400 * 0.8 * 0.5);
    const back = reload(g);
    expect(back.install(spare.id).ok).toBe(true);
    expect(usedSnap(cpu(back))?.ticks).toBe(LIFE / 2);
    const again = reload(back);
    expect(usedSnap(cpu(again))?.ticks).toBe(LIFE / 2);
  });

  it('a condition that is no share of 1 is no save', () => {
    cpu().condition = 1.5;
    expect(() => reload(g)).toThrow(/condition/u);
  });
});
