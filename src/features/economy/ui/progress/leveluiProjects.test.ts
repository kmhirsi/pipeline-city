import { describe, expect, it } from 'vitest';
import type { MachineSummary, Snapshot } from '@/worker/game/game';
import { snap } from '@/core/ui/testdata';
import { balancerAccount, machineAccount } from '@/core/ui/testdata.fleet';
import type { LevelGoal } from './leveluiGoal';
import { projectGoal } from './leveluiProjects';

const offer = (id: string, price: number, affordable = false): Snapshot['purchases'][number] => ({
  id,
  name: id,
  kind: 'rack',
  price,
  affordable,
});
const RACK = offer('rack1', 5900);

/** What a processor with two threads and OS 3 lacks for the Compute jobs. */
const WEAK: MachineSummary['lacks'] = {
  compute: [
    { kind: 'cores', min: 8 },
    { kind: 'os', min: 4 },
  ],
};
const pc = (id: number, weak = false): MachineSummary => machineAccount({ id, lacks: weak ? WEAK : {} });

/** The project of a player at level 14 with $700. */
function project(o: Partial<Snapshot>, machines: MachineSummary[], owned?: boolean): LevelGoal | null {
  const s = snap({
    level: { ...snap().level, level: 14 },
    purchases: [RACK],
    money: 700,
    ...o,
  });
  if (owned === undefined) {
    return projectGoal(s, machines);
  }
  const balancer = balancerAccount({ owned }),
    rackNet = { router: { ports: 4, used: 2 }, switches: [], balancer, controllers: [] };
  return projectGoal({ ...s, rackNet }, machines);
}

describe('the projects between level 14 and the half rack', () => {
  it('starts with eight threads, then comes the second PC', () => {
    const goal = { need: '8 threads for PC 1', gain: 'CPU and OS 4, $700 of $2,000' };
    expect(project({}, [pc(1, true)])).toStrictEqual({ ...goal, at: 'cpu5s', price: 2000, ready: false });
    expect(project({ money: 2100 }, [pc(1, true)])).toMatchObject({
      need: 'You can give PC 1 8 threads',
      gain: 'with a CPU and OS 4',
      ready: true,
    });
    expect(`${goal.need}: ${goal.gain}`.length).toBeLessThanOrEqual(55); // (what a bar of 1600 px shows of it)
  });

  it('then the balancer between two PCs, then the threads of the slower one, then none: the rack leads', () => {
    expect(project({}, [pc(1), pc(2, true)], false)).toMatchObject({
      need: 'Send clients to the least busy PC',
      gain: 'a load balancer, $300',
      at: 'balancer',
    });
    expect(project({}, [pc(1), pc(2, true)], true)?.need).toBe('8 threads for PC 2');
    expect(project({}, [pc(1), pc(2)], true)).toBeNull();
  });

  it('names the balancer while the router shares the clients too: it does better than one after the other', () => {
    const on = {
      sharing: {
        mode: 'on' as const,
        split: { everyday: [1], maths: [1], data: [1], web: [1], secure: [1], compute: [1] },
        idle: null,
      },
    };
    expect(project(on, [pc(1), pc(2, true)], false)?.at).toBe('balancer');
    expect(project(on, [pc(1), pc(2)], true)).toBeNull();
  });

  it('says nothing under level 14, and nothing once the rack can be bought or is there', () => {
    const early = { level: { ...snap().level, level: 13 } };
    expect(project(early, [pc(1, true)])).toBeNull();
    expect(project({ purchases: [offer('rack1', 5900, true)] }, [pc(1, true)])).toBeNull();
    expect(project({ purchases: [] }, [pc(1, true)])).toBeNull();
  });
});
