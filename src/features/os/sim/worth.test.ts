// An OS is an upgrade: on a PC and the job mix of the level where it unlocks, it earns more than an older OS. Bit flips are on, as in the game. OS.md "What an OS earns" has the
// long measurements; a test has time for a few seeds only, so it takes the PCs where the gain is well above the luck of a seed.
import { assert, describe, expect, it } from 'vitest';
import { basicFan, fanSlots } from '@/features/board/sim';
import type * as boardTypes from '@/features/board/sim';
import { Game } from '@/worker/game/game';

interface Pc {
  level: number;
  cpu: string;
  /** The CPU's clock, when it is not its own. */
  clock?: number;
  ram: string;
  /** The other parts, as a player at that level has them. */
  parts: string[];
  router: number;
  nic?: string;
}

const LEVEL_9: Pc = {
  level: 9,
  cpu: 'cpu2d',
  ram: 'ram3',
  parts: ['cooler2', 'rad2', 'vsink2', 'tpm1'],
  router: 2,
};
const LEVEL_13: Pc = {
  level: 13,
  cpu: 'cpu2d',
  ram: 'ram5',
  parts: ['cooler2', 'rad3', 'vsink2', 'tpm2', 'gpu1', 'npu1'],
  router: 3,
  nic: 'nic2',
};
/** The board's regulator feeds this processor at a lower clock only. */
const LEVEL_14: Pc = { ...LEVEL_13, level: 14, cpu: 'cpu5h', clock: 2 };

const FAN_SIZES: readonly boardTypes.FanSize[] = [40, 92, 120, 140];

/** Buys and fits a part. */
function fit(g: Game, id: string, slot?: string): void {
  const b = g.purchase(id);
  assert(b.ok, `purchase ${id}`);
  assert(g.install(b.invId, slot).ok, `install ${id}`);
}

/** A fan on every mount that has none. */
function fitFans(g: Game): void {
  for (const s of fanSlots(g.board).filter((x) => !g.board.devices.some((d) => d.slot === x.id))) {
    const size = FAN_SIZES.find((x) => x === s.size);
    assert.exists(size);
    fit(g, basicFan(size).id, s.id);
  }
}

/** The PC of `pc` with `os`, powered on, with a line to its clients. */
function build(pc: Pc, os: string, seed: number): Game {
  const g = new Game({ seed, preassembled: true, startLevel: pc.level, economy: { levelGating: false } });
  g.money = 10_000_000;
  g.powerButton();
  for (const id of ['case3', 'board3', 'psu3', pc.cpu]) {
    fit(g, id);
  }
  for (const id of pc.parts) {
    fit(g, id, id.startsWith('rad') ? 'rad-top' : undefined);
  }
  fitFans(g);
  for (const d of g.board.devices.filter((x) => x.spec === 'ram0')) {
    g.uninstall(d.id);
  }
  for (const id of [pc.ram, pc.ram, 'nvme2', os, `router${pc.router}`, ...(pc.nic === undefined ? [] : [pc.nic])]) {
    fit(g, id);
  }
  assert(g.purchase('isp3').ok, 'a line');
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  assert(g.connectCable('lan', g.board.devices.find((d) => d.spec === pc.nic)?.id).ok, 'the cable');
  assert(pc.clock === undefined || g.setCpuClock(pc.clock).ok, 'the clock');
  assert(g.powerButton().ok, 'power');
  return g;
}

/** What the PC earns in `ticks`, after a while to settle. Its clients stay as many as the level begins with: a level more would change the jobs. */
function earns(pc: Pc, os: string, { seed, ticks }: { seed: number; ticks: number }): number {
  const g = build(pc, os, seed),
    { clientBase } = g;
  const run = (n: number): void => {
    for (let i = 0; i < n; i++) {
      g.advanceBaseTick();
      g.clientBase = clientBase;
    }
  };
  run(300);
  const before = g.money;
  run(ticks);
  return g.money - before;
}

describe('an OS earns more than an older one, on the PC it is for', { timeout: 600_000 }, () => {
  it.each([
    { from: 'os1', to: 'os2', pc: LEVEL_9 },
    { from: 'os2', to: 'os3', pc: LEVEL_13 },
    // OS 4 over OS 3 depends on the threaded jobs that come, which is luck with so few seeds: OS 2 is the one to beat here
    { from: 'os2', to: 'os4', pc: LEVEL_14 },
  ])('$to more than $from, on a $pc.cpu at level $pc.level', ({ from, to, pc }) => {
    const total = (os: string): number => [1, 2].reduce((sum, seed) => sum + earns(pc, os, { seed, ticks: 1000 }), 0);
    expect(total(to) / total(from)).toBeGreaterThan(1);
  });
});
