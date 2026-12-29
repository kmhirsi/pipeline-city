// The clients that a group of machines brings (ownMachine.ts). The second PC: `machineKinds.test.ts`.

import { beforeAll, describe, expect, it, vi } from 'vitest';
import { sharedRig } from '@/worker/game/rack.testkit';
import { ECONOMY } from './economy';

beforeAll(() => {
  ECONOMY.levelGating = false;
  ECONOMY.caseGating = false;
  ECONOMY.lossTable = false;
});

describe('the clients of a group', () => {
  const { fleet, first, host } = sharedRig({ servers: 3, economy: { baseDemandPerTick: 0.03 } });
  const webShare = (): number => {
    first.biz.lvl = 9;
    return first
      .arrivalMix()
      .filter(([c]) => c.id === 'web')
      .reduce((sum, [, weight]) => sum + weight, 0);
  };
  const demandOf = (machines: number[]): [number, number] => {
    first.setGroup('web', machines);
    return [webShare(), first.demand()];
  };

  it('a server of four cores brings as many as two PCs', () => {
    const [w1, d1] = demandOf([1]),
      [w2, d2] = demandOf([2]),
      [w3, d3] = demandOf([2, 3]),
      [w4, d4] = demandOf([1, 2, 3, 4]);
    expect(w2 / w1).toBeCloseTo(3);
    expect(w3 / w1).toBeCloseTo(5);
    expect(w4 / w1).toBeCloseTo(7);
    expect(d3 - d2).toBeCloseTo(d2 - d1);
    expect(d4 - d3).toBeCloseTo(d2 - d1);
  });

  it('a fleet with a demand above one a tick gets more than one client a tick', () => {
    first.progress.poweredOn = true;
    const demand = vi.spyOn(first, 'demand').mockReturnValue(2.5),
      came = (): number => first.nextKeyId + first.dropped,
      before = came();
    for (let i = 0; i < 1000; i++) {
      first.arrivals();
    }
    demand.mockRestore();
    expect((came() - before) / 1000).toBeCloseTo(2.5, 1);
  });

  it('a group brings as many while its load balancer is off the network, because the router shares then; a machine that takes no clients brings none', () => {
    const [w1] = demandOf([1]),
      [w2] = demandOf([1, 3, 4]);
    host.powerButton();
    fleet[0]?.advanceBaseTick();
    expect(webShare()).toBe(w2);
    for (const g of fleet.slice(2)) {
      expect(g.setDrain(true)).toStrictEqual({ ok: true });
    }
    expect(webShare()).toBe(w1);
  });
});
