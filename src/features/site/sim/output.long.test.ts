// The best server of each class of job, played: what it gets done for each kW holds `BEST_WORK` (output.ts), the 100 % of the last goal. After a change of the pay
// table, of a server's parts or of the power model, measure again and write the new numbers there.

import { beforeAll, describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { bareServer, fitServer, ticks } from '@/worker/game/server.testkit';
import { ECONOMY } from '../../economy/sim/economy';
import { jobTicks } from '../../economy/sim/jobTicks';
import { jobClass, LEVELS } from '../../economy/sim/levels';
import { clientTypeOf } from '../../network/sim/ports';
import { BEST_WORK } from './output';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
});

const FANS = Array.from({ length: 5 }, () => 'fan80h');
const KIT = ['psus3', 'cpus3', 'heats3', 'rams1'].flatMap((id) => [id, id]);
const CARD: Readonly<Record<string, string>> = { gpu: 'gpus2', npu: 'npus2' };

/** A deep server with the best parts, and the card that this class needs. */
function best(cls: string): Game {
  const g = bareServer(5, { isp: 'isp5', router: 'router4', economy: { queueCap: 40, memoryFlipRate: 0 } });
  const card = CARD[cls];
  fitServer(g, [...KIT, ...FANS, 'nvmes1', 'os4', 'tpm2', 'nics2', ...(card === undefined ? [] : [card])]);
  g.connectCable('lan', g.board.devices.find((d) => d.spec === 'nics2')?.id);
  g.setPort(clientTypeOf(cls));
  g.biz.clientBase = must(LEVELS.at(-1), 'the top level').threshold;
  for (let i = 0; i < 4000 && !g.linkUsable; i++) {
    g.advanceBaseTick();
  }
  return g;
}

/** Ticks of paid work in a tick for each kW, with clients of one class that never end. */
function workOf(cls: string): number {
  const g = best(cls),
    { template, scale } = must(jobClass(cls), cls),
    deliver = g.deliver.bind(g),
    sum = { work: 0, watts: 0 };
  g.deliver = (key, how) => {
    sum.work += jobTicks(key);
    return deliver(key, how);
  };
  const run = (n: number): void => {
    for (let t = 0; t < n; t++) {
      for (let i = g.offersQ.waiting().length; i < 30; i++) {
        g.enqueue({ template, scale, cls, pick: true, net: true });
      }
      ticks(g, 1);
      sum.watts += g.wallW;
    }
  };
  run(500); // (the tray, the drive and the card fill first)
  Object.assign(sum, { work: 0, watts: 0 });
  run(600);
  return sum.work / (sum.watts / 1000);
}

describe('the best server', () => {
  it.each(['web', 'gpu', 'hpc'] as const)('does what the last goal expects of it with %s jobs', (cls) => {
    const ratio = workOf(cls) / BEST_WORK[cls];
    expect(ratio).toBeGreaterThan(0.8);
    expect(ratio).toBeLessThan(1.2);
  });
});
