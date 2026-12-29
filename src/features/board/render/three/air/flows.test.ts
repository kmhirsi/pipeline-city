import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AirSim } from './build';
import type * as planTypes from './planTypes';
import { packed, unpacked } from './sent';

vi.mock(import('@/core/render/three/endworker'), () => ({
  endWorker: (w) => {
    w.terminate();
  },
}));

const fan = (id: string, wall: number, into: boolean): planTypes.PlanFan => ({
  id,
  bank: id,
  kind: 'wall',
  wall,
  centre: [0, 3000, 2000],
  r: 1100,
  into,
  q: 1e11,
});
/** A case with a fan in front that blows in and one at the rear that draws out. */
const plan = (key: string): planTypes.AirPlan => ({
  key,
  min: [0, 0, 0],
  max: [8000, 6000, 4000],
  boxes: [{ id: 'card', min: [2000, 2000, 0], max: [5000, 2600, 3000], k: [0, 0, 0] }],
  vents: [],
  fans: [fan('front', 1, true), fan('rear', 0, false)],
  bodies: [],
});

function solved(p: planTypes.AirPlan): AirSim {
  const sim = new AirSim(p);
  sim.run(1e6);
  return sim;
}

/** A worker that answers when the test says so, with a copy, as a message makes one. */
class SlowWorker extends EventTarget {
  static all: SlowWorker[] = [];
  readonly asked: planTypes.AirPlan[] = [];
  ended = false;

  constructor() {
    super();
    SlowWorker.all.push(this);
  }
  postMessage(p: planTypes.AirPlan): void {
    this.asked.push(p);
  }
  terminate(): void {
    this.ended = true;
  }
  answer(p: planTypes.AirPlan): void {
    const data = structuredClone(solved(p));
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

const theWorker = (): SlowWorker => {
  const [w] = SlowWorker.all;
  if (!w) {
    throw new Error('no worker was started');
  }
  return w;
};

describe('the air of a PC, solved by a worker', () => {
  beforeEach(() => {
    SlowWorker.all = [];
    vi.stubGlobal('Worker', SlowWorker);
    vi.resetModules();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('is the same air after its way by message', () => {
    const here = solved(plan('a')),
      sent = solved(plan('a')),
      there = unpacked(structuredClone(sent, { transfer: packed(sent).filter((b) => b instanceof ArrayBuffer) }));
    for (const s of [here, there]) {
      s.levels(() => 0.8);
    }
    expect([...there.field.u]).toStrictEqual([...here.field.u]);
    expect(there.inlet(0.4)).toStrictEqual(here.inlet(0.4));
    expect(there.grid.cellAt(3000, 2300, 1000)).toBe(here.grid.cellAt(3000, 2300, 1000));
  });

  it('is asked for once, and kept', async () => {
    const { AirFlows } = await import('./flows'),
      flows = new AirFlows(),
      a = plan('a');
    expect(flows.of(a)).toBeNull();
    expect(flows.of(a)).toBeNull();
    expect(theWorker().asked).toHaveLength(1);
    theWorker().answer(a);
    const air = flows.of(a);
    expect(air?.field.ready).toBe(true);
    expect(flows.of(a)).toBe(air);
    expect(theWorker().asked).toHaveLength(1);
  });

  it('of the newest plan is next: those between are never solved', async () => {
    const { AirFlows } = await import('./flows'),
      flows = new AirFlows();
    for (const key of ['a', 'b', 'c']) {
      flows.of(plan(key));
    }
    theWorker().answer(plan('a'));
    expect(theWorker().asked.map((p) => p.key)).toStrictEqual(['a', 'c']);
  });

  it('is solved here when the worker fails', async () => {
    const { AirFlows } = await import('./flows'),
      flows = new AirFlows();
    flows.of(plan('a'));
    theWorker().dispatchEvent(new Event('error'));
    const air = flows.of(plan('a'));
    expect(air?.field.ready).toBe(false);
    expect(theWorker().ended).toBe(true);
  });
});
