// The second PC pays: built from its own kit, as its guide builds it, it brings in clearly more than one good PC alone, and the reputation holds. (When it
// made all clients come twice as often, the first PC had too much work: its clients waited, and the reputation fell for both.)

import { expect, test } from 'vitest';
import { must } from '../../features/cpu/sim/must';
import { CAMPAIGN_POWER_RATE } from '../../features/economy/sim/economy';
import { LEVELS } from '../../features/economy/sim/levels';
import { SECOND_PC } from '../../features/economy/sim/machineOffers';
import { Game } from './game';

const LEVEL = 11;
const START = 1000;
const TICKS = 4000;

const GOOD_PC = [
  'case2',
  'board2',
  'psu2',
  'cpu3',
  'ram3',
  'nvme2',
  'os1',
  'cooler2',
  'rad1',
  'gpu1',
  'tpm1',
  'fan120',
];

/** Fits these parts, from the shelf when it has them, with every cable, and switches the PC on. */
function build(g: Game, parts: readonly string[]): void {
  for (const id of parts) {
    if (!g.inventory.some((i) => i.spec === id)) {
      g.purchase(id);
    }
    const item = must(
      g.inventory.find((i) => i.spec === id),
      id,
    );
    expect([id, g.install(item.id).ok]).toStrictEqual([id, true]);
  }
  for (const cable of [...g.missingCables(), 'lan']) {
    g.connectCable(cable);
  }
  expect(g.powerButton().ok).toBe(true);
}

/** A player at level 11 with one good PC on the network. */
function player(): Game {
  const g = new Game({
    seed: 7,
    preassembled: true,
    startLevel: LEVEL,
    economy: { levelGating: false, powerRatePerWh: CAMPAIGN_POWER_RATE },
  });
  g.money = 1e7;
  g.progress.poweredOn = true;
  g.biz.clientBase = must(LEVELS[LEVEL - 1], 'the level').threshold;
  g.powerButton(); // (it starts switched on: off for the parts)
  expect(g.powered).toBe(false);
  // (the slow stick of a new game goes out, not beside the new one: it would hold the whole PC back)
  g.uninstall(
    must(
      g.board.devices.find((d) => d.spec === 'ram0'),
      'the first stick',
    ).id,
  );
  build(g, ['router2', ...GOOD_PC]);
  g.purchase('isp3');
  return g;
}

/** What the business earns in a minute, once it has settled, and its mean reputation; the level stays. */
function run(g: Game): { income: number; reputation: number } {
  const { lvl } = g.biz;
  let from = 0;
  let reputation = 0;
  for (let i = 0; i < START + TICKS; i++) {
    from = i === START ? g.money : from;
    g.advanceBaseTick();
    g.biz.lvl = lvl;
    reputation += i < START ? 0 : g.reputation() / TICKS;
  }
  return { income: (g.money - from) / (TICKS / 60), reputation };
}

test('the second PC with its kit, a drive and an OS brings in clearly more than one good PC alone, at no cost to the reputation', () => {
  const one = run(player());
  const g = player();
  g.purchase(SECOND_PC.id);
  const second = must(g.biz.machine(2), 'PC 2');
  build(second, [...SECOND_PC.kit, 'ssd1', 'os1']);
  second.setPort('everyday'); // (as the guide says)
  const two = run(g);
  expect(two.income).toBeGreaterThan(1.3 * one.income);
  expect(two.reputation).toBeGreaterThan(0.9 * one.reputation);
});
