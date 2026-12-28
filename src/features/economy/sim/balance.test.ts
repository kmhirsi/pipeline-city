// The pay and price rule (GAME.md "Pay and prices"): a job pays for its time on the PC its level expects, a part costs minutes of that income, and one factor grows.
import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { econ, rig } from '@/worker/game/testkit';
import { getSpec } from '../../board/sim';
import { isServerPart } from '../../board/sim/specs';
import { JOB_DEX, taskLevel } from '../../jobs/sim/jobdex';
import { ECONOMY, offerPrice, payout } from './economy';
import { JOB_TICKS, jobTicks } from './jobTicks';
import { jobClass, LEVELS, levelPayMul, unlockLevelOf } from './levels';

const TICKS_PER_MINUTE = 240;
/** What the PC a level expects earns when it is never idle, dollars a minute. */
const income = (level: number): number => ECONOMY.payPerTick * TICKS_PER_MINUTE * levelPayMul(level);
const priceOf = (id: string): number => offerPrice(id) ?? 0;
/** The minutes of income an item costs at the level that opens it. */
const minutes = (id: string): number => priceOf(id) / income(unlockLevelOf(id));

const ticksOf = (id: string): number => JOB_TICKS[id] ?? 0;
const classPay = (cls: string): number => jobClass(cls)?.payMul ?? 0;
const kindOf = (id: string): string => (id.startsWith('case') ? 'case' : (getSpec(id)?.kind ?? id));
/** The arrivals per tick at a reputation of 1. */
const arrivalRate = (level: number): number => {
  const s = new Game({ seed: 1, preassembled: true, startLevel: level }).snapshot();
  return s.demandRate / s.reputation;
};

/** The kinds that arrive as jobs. */
const kinds = JOB_DEX.filter((e) => e.contract !== true && e.planned !== true);
const BIG = new Set(['cpu', 'gpu', 'npu']);
const COMFORT = new Set(['fan', 'radiator', 'vrm-sink', 'ram-sink', 'case']);
const PAID_FROM = 5;
/** A server's part has a price of its own: what it brings in the rack (serverPrices.test.ts). */
const forServer = (id: string): boolean => {
  const spec = getSpec(id);
  return spec !== undefined && isServerPart(spec);
};
/** The parts that follow the price rule, by what they are. */
const items = LEVELS.filter((l) => l.level >= PAID_FROM).flatMap((l) =>
  l.unlocks.filter((id) => priceOf(id) > 0 && !forServer(id)),
);
const PRICE_BANDS = [
  {
    what: 'a processor or a card',
    ids: items.filter((id) => BIG.has(kindOf(id))),
    min: 3.5,
    max: 30,
  },
  {
    what: 'cooling, a fan or a case',
    ids: items.filter((id) => COMFORT.has(kindOf(id))),
    min: 0,
    max: 4,
  },
  {
    what: 'any other part',
    ids: items.filter((id) => !BIG.has(kindOf(id)) && !COMFORT.has(kindOf(id))),
    min: 0.4,
    max: 23,
  },
];
/** The last level whose pay is above the one before it: the first server rack belongs here. */
const LAST_RAISE = 14;
/** The cores that a job is paid for: a high-performance one holds 2, 4 or 8 threads, and its pay counts three cores. */
const paidCores = (cls: string): number => (cls === 'hpc' ? 3 : 1);

describe('what a job pays', () => {
  it('is its time at one rate: no kind has no time, and none pays more than two minutes of income', () => {
    for (const e of kinds) {
      const ticks = ticksOf(e.id);
      expect(ticks, `${e.id} has a time`).toBeGreaterThan(0);
      const level = taskLevel(e);
      const pay = payout({
        cfg: ECONOMY,
        ticks: ticks * classPay(e.cls),
        turnaround: 1,
        late: false,
        levelPay: levelPayMul(level),
      });
      expect(pay / income(level), `${e.id}: minutes of income`).toBeLessThan(2 * paidCores(e.cls));
    }
  });

  it('class and speed change it by tens of percent, never by a multiple, but for a job that holds many threads', () => {
    for (const e of kinds) {
      expect(jobClass(e.cls)?.payMul).toBeGreaterThanOrEqual(1);
      expect(jobClass(e.cls)?.payMul).toBeLessThanOrEqual(1.5 * paidCores(e.cls));
    }
    expect(ECONOMY.speedMax / ECONOMY.speedMin).toBeLessThan(1.6);
  });

  it('does not depend on the PC: the same job is worth the same on a slow and on a fast one', () => {
    const slow = rig('ssd1', { cpu: 'cpu1', startLevel: 6 }).snapshot().tray.at(0);
    const fast = rig('nvme2', { cpu: 'cpu3', ram: 'ram2', startLevel: 6 }).snapshot().tray.at(0);
    expect(slow?.payoutEstimate).toBeGreaterThan(0);
    expect(slow?.payoutEstimate).toBe(fast?.payoutEstimate);
  });

  it('a key of the mixed template counts as the kind it is, and a bigger scale in proportion', () => {
    const cli = { template: 'cli', cls: 'cli', scale: 1 };
    expect(jobTicks({ ...cli, type: 'calc' })).toBe(JOB_TICKS['calc']);
    expect(jobTicks({ template: 'cli.scan', type: 'scan', cls: 'scan', scale: 8 })).toBe(2 * ticksOf('scan'));
  });
});

describe('what grows with the level', () => {
  it('only the pay of a job, a few percent a level, and it stops at the level of the rack', () => {
    const steps = LEVELS.slice(1).map((l, i) => l.payMul / levelPayMul(i + 1));
    const rising = steps.slice(0, LAST_RAISE - 1);
    expect(Math.min(...rising)).toBeGreaterThan(1.02);
    expect(Math.max(...rising)).toBeLessThan(1.05);
    expect(new Set(steps.slice(LAST_RAISE - 1))).toStrictEqual(new Set([1]));
  });

  it('the number of clients follows the reputation alone', () => {
    expect(arrivalRate(18)).toBeCloseTo(arrivalRate(1), 9);
  });
});

describe('what a part costs, in minutes of income at its level', () => {
  it.each(PRICE_BANDS)('$what costs $min to $max minutes', ({ ids, min, max }) => {
    expect(ids.length).toBeGreaterThan(5);
    expect(ids.filter((id) => Math.min(Math.max(minutes(id), min), max) !== minutes(id))).toStrictEqual([]);
  });

  it('from level 6 to 11 a level opens more than its own time can pay for: the player has to choose', () => {
    for (const l of LEVELS.slice(5, 11)) {
      expect(
        l.unlocks.reduce((s, id) => s + minutes(id), 0),
        `level ${l.level}`,
      ).toBeGreaterThan(8);
    }
  });
});

describe('the picture jobs', () => {
  it('wait for a graphics card: without one they are refused, not drawn by the processor', () => {
    const g = new Game({ seed: 3, preassembled: true, sandbox: true, economy: econ() });
    g.setLevel(10);
    expect(g.spawnKey('gpu').ok).toBe(true);
    const key = g.snapshot().tray.find((k) => k.cls === 'gpu');
    expect(key).toMatchObject({ runnable: false, missing: ['a GPU'] });
  });
});
