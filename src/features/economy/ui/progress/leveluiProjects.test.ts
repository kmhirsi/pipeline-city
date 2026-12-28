import { describe, expect, it } from 'vitest';
import type { MachineSummary, Snapshot } from '@/worker/game/game';
import { snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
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

const sharing = (mode: 'on' | 'hand'): NonNullable<Snapshot['sharing']> => ({
  mode,
  split: { everyday: [1], maths: [1], data: [1], web: [1], secure: [1], compute: [1] },
  idle: null,
});

/** The project of a player at level 14 with $700, who splits the clients by hand. */
function project(o: Partial<Snapshot>, machines: MachineSummary[], owned?: boolean): LevelGoal | null {
  const s = snap({
    level: { ...snap().level, level: 14 },
    purchases: [RACK],
    money: 700,
    sharing: sharing('hand'),
    ...o,
  });
  if (owned === undefined) {
    return projectGoal(s, machines);
  }
  const program = { machine: null, live: false, how: 'fewest' as const, groups: {}, out: [], open: 0, most: 64 };
  const balancer = { ...program, owned, price: 900, share: 0, blocks: {} };
  const rackNet = { router: { ports: 4, used: 2 }, switches: [], balancer, controllers: [] };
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
      need: 'Share the clients between your PCs',
      gain: 'a load balancer, $900',
      at: 'balancer',
    });
    expect(project({}, [pc(1), pc(2, true)], true)?.need).toBe('8 threads for PC 2');
    expect(project({}, [pc(1), pc(2)], true)).toBeNull();
  });

  it('names no balancer while the router shares the clients itself', () => {
    const on = { sharing: sharing('on') };
    expect(project(on, [pc(1), pc(2, true)], false)?.need).toBe('8 threads for PC 2');
    expect(project(on, [pc(1), pc(2)], false)).toBeNull();
  });

  it('says nothing under level 14, and nothing once the rack can be bought or is there', () => {
    const early = { level: { ...snap().level, level: 13 } };
    expect(project(early, [pc(1, true)])).toBeNull();
    expect(project({ purchases: [offer('rack1', 5900, true)] }, [pc(1, true)])).toBeNull();
    expect(project({ purchases: [] }, [pc(1, true)])).toBeNull();
  });
});
