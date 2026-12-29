import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { ContractSnap } from '@/worker/game/types';
import { active, contracts, data, held, orders } from '../progress/deals.testdata';
import { contractRows, summaryOf } from './contractsState';
import { dataRow } from './dataRow';
import { contractNews } from './news';
import { orderRow } from './orderRow';

const PC = [machineAccount()];
const row = (o: Partial<ContractSnap> = {}, machines = PC) => dataRow(held(o), machines);
const fact = (r: ReturnType<typeof row>, label: string) => r.facts.find((f) => f.label === label);

describe('a storage contract that runs', () => {
  it('says that a machine works on it only while it does', () => {
    expect(row().state).toMatchObject({ tone: 'plain', text: 'Ready' });
    expect(row({ pending: 1, readLeft: 3 }).state).toMatchObject({ tone: 'ok', text: 'Working: PC 1 sends a file' });
    expect(row({ readAgo: 2 }).state.text).toBe('Working: PC 1 sent a file');
  });

  it('has the target, the value now, the margin and the price of a miss', () => {
    const r = row({ missed: 1 });
    expect(fact(r, 'Target')?.text).toBe('Each read in 1m 30s');
    expect(fact(r, 'Now')).toMatchObject({ text: 'Last read took 6s', sub: '7 served, 1 missed' });
    expect(fact(r, 'Margin')).toMatchObject({ text: '3 more misses allowed', sub: 'The 5th miss ends it' });
    expect(fact(r, 'If you miss')).toMatchObject({ text: '$5 a read', sub: 'If it ends: $40 and reputation' });
    expect(r).toMatchObject({ got: '$280', all: 'of $375', progress: 0.75 });
  });

  it('is at risk after a late read, and before the miss that ends it: another drive helps', () => {
    expect(row({ late: true, missed: 1 })).toMatchObject({
      state: { tone: 'warn' },
      act: { does: 'move' },
      cures: true,
    });
    expect(row({ missed: 4 }).state.text).toBe('At risk: the next miss ends it');
  });

  it('is stopped while its machine is off: one press starts it, or leads to the machine that cannot start', () => {
    const off = row({ cause: 'off', health: 'unservable' });
    expect(off.state).toMatchObject({ tone: 'bad', text: 'Stopped: PC 1 is off' });
    expect(off.act).toMatchObject({ does: 'send', send: [{ type: 'powerButton', machine: 1 }] });
    const dead = row({ cause: 'off', health: 'unservable' }, [machineAccount({ cannot: 'no power supply' })]);
    expect(dead.act).toStrictEqual({ label: 'Go to PC 1', does: 'visit', machine: 1 });
  });

  it('says how far a move is, and why it waits', () => {
    const move = { machine: 2, on: 'PC 2', drive: 'NVMe', done: 0.5, left: 18, wait: null };
    expect(row({ move })).toMatchObject({ state: { text: 'Moving to PC 2: 18s left' }, act: { does: 'cancel' } });
    expect(row({ move: { ...move, wait: 'PC 2 is off' } }).state).toMatchObject({
      tone: 'warn',
      text: 'Moving to PC 2: it waits',
    });
  });

  it('is red when the data is lost', () => {
    expect(row({ health: 'lost' }).state).toMatchObject({ tone: 'bad', text: 'Stopped: the data is lost' });
  });
});

describe('a client order that runs', () => {
  it('waits, runs on a named machine, falls behind', () => {
    const key = { id: 1, type: 'loan', at: 'run' } as const;
    expect(orderRow(active(), PC).state.text).toBe('Waiting for the next job');
    expect(orderRow(active({ keys: [1, 2] }), [machineAccount({ work: [key] })]).state).toStrictEqual({
      tone: 'ok',
      text: 'Working: 1 job runs',
      cause: '1 on PC 1. 1 waits.',
    });
    expect(orderRow(active({ done: 2 }), PC).state.tone).toBe('plain');
    expect(orderRow(active({ done: 1 }), PC).state).toMatchObject({ tone: 'warn', text: 'At risk: 3 jobs behind' });
    expect(orderRow(active({ missing: ['a TPM'] }), PC).state.text).toBe('Stopped: it needs a TPM');
  });
});

describe('all that the player has taken', () => {
  it('puts first what needs the player, and counts it', () => {
    const s = snap({
        orders: orders({ active: active() }),
        contracts: contracts({ offers: [data()], active: [held(), held({ id: 5, cause: 'off' })] }),
      }),
      rows = contractRows(s, PC);
    expect(rows.map((r) => r.key)).toStrictEqual(['data-5', 'data-4', '3-6-batch']);
    expect(summaryOf(rows)).toBe('3 contracts: 2 fine, 1 needs you');
    expect(summaryOf([])).toBe('No contracts now');
  });
});

const seen = (list: ContractSnap[], tick = 0) => ({ tick, contracts: contracts({ active: list }) });
const missed = (n: number) => seen([held({ missed: n })]);
/** The rule for archives is on, or it went off for a reason. */
const ruled = (rule: { on: boolean; off?: string }) => {
  const s = seen([]);
  Object.assign(s.contracts.rules.rules['cloud.archive'], rule);
  return s;
};

describe('the news of the contracts', () => {
  it('tells of the first miss, of the last one that is allowed, and of an early end; a normal end is silent', () => {
    expect(contractNews(missed(0), missed(1))).toMatchObject({ risk: true, deals: true });
    expect(contractNews(missed(1), missed(2))).toBeNull();
    expect(contractNews(missed(3), missed(4))?.text).toContain('one more missed read');
    expect(contractNews(missed(0), seen([]))?.text).toContain('ended early');
    // (a fast game has many ticks between two snapshots)
    const last = seen([held({ left: 30 })]);
    expect(contractNews(last, seen([], 40))).toBeNull();
  });

  it('tells that a rule went off by itself', () => {
    const news = contractNews(ruled({ on: true }), ruled({ on: false, off: 'the contract with Acme broke' }));
    expect(news?.text).toBe('Your rule stopped: the contract with Acme broke.');
  });
});
