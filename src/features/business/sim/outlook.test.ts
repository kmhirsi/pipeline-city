import { describe, expect, it } from 'vitest';
import { eachType } from './clientTypes';
import { MINUTE } from './config';
import * as outlook from './outlook';
import { newState } from './state';
import type { Shop } from './trade';
import type { BusinessState, PerType } from './types';

const MIX: PerType = { everyday: 60, data: 20, web: 20, secure: 0, compute: 0, maths: 0 };
const EVEN: PerType = eachType(() => 1);
const TARGET = 60;

const works = (over: Partial<outlook.Works> = {}): outlook.Works => ({
  groups: [{ machines: 1, types: ['everyday', 'data', 'web'] }],
  ability: eachType(() => ({ can: 1, missing: [] })),
  usual: eachType(() => ({ ticks: 20, pay: 10 })),
  repOf: (ticks) => Math.min(4, Math.max(0.4, TARGET / ticks)),
  giveUp: 150,
  ...over,
});

/** A shop that has done jobs of three types as the almanac says, each with this wait. */
function measured(wait: Partial<PerType> = {}): BusinessState {
  const s = newState();
  for (const t of ['everyday', 'data', 'web'] as const) {
    Object.assign(s.types[t], { jobs: 50, ran: 1, paid: 1, wait: wait[t] ?? TARGET });
  }
  return s;
}

/** What it comes to when the town sends other clients. */
function look(
  weights: Partial<PerType>,
  at: { s?: BusinessState; works?: outlook.Works; flow?: number } = {},
): outlook.Outlook {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the outlook reads these fields alone
  const shop = { mix: MIX, flow: at.flow ?? 1 } as unknown as Shop;
  const tell = outlook.tellerOf(at.s ?? measured(), shop, { works: at.works ?? works(), weights: EVEN });
  return tell({ ...EVEN, ...weights }, () => 'normal');
}

describe('the outlook of a shop', () => {
  it('with the market as it is, it goes on as it does', () => {
    const out = look({});
    expect(out.rep).toBeCloseTo(1, 1);
    expect(outlook.total(out.done)).toBeCloseTo(1, 1);
    expect(out.busy).toBeCloseTo((20 / MINUTE) * outlook.total(out.done), 1);
  });

  it('more clients of a type that waits long lower the reputation, and with it all the work', () => {
    const slow = { s: measured({ data: 200 }) };
    const [now, then] = [look({}, slow), look({ data: 2.5, everyday: 0.5 }, slow)];
    expect(then.rep).toBeLessThan(now.rep);
    expect(then.done.web).toBeLessThan(now.done.web);
  });

  it('a machine takes no more than its time: the rest of the clients leave', () => {
    const out = look({}, { flow: 9, works: works({ repOf: () => 1 }) });
    expect(out.busy).toBeLessThanOrEqual(1);
    expect(out.away).toBeGreaterThan(0.5);
    expect(outlook.total(out.done) * (20 / MINUTE)).toBeLessThanOrEqual(1);
  });

  it('more machines for the same work take more of it', () => {
    const two = works({ repOf: () => 1, groups: [{ machines: 2, types: ['everyday', 'data', 'web'] }] });
    const one = works({ repOf: () => 1 });
    const ratio =
      outlook.total(look({}, { flow: 9, works: two }).done) / outlook.total(look({}, { flow: 9, works: one }).done);
    expect(ratio).toBeCloseTo(2, 5);
  });

  it('work that no machine can run brings nothing and costs reputation', () => {
    const ability = { ...works().ability, data: { can: 0, missing: [] } };
    const weak = { works: works({ ability }) };
    const [now, then] = [look({}, weak), look({ data: 4 }, weak)];
    expect(then.done.data).toBe(0);
    expect(then.rep).toBeLessThan(now.rep);
  });
});
