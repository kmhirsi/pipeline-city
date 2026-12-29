// The Traffic window in words: who takes each type of client, why the others do not, and the suggested split.
import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { balancerAccount, machineAccount } from '@/core/ui/testdata.fleet';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { portRows } from './portTableModel';
import { chipsOf, isSuggested, lackLine, splitAdvice, wayOf } from './trafficModel';

const ALL = ['everyday', 'maths', 'data', 'web', 'secure', 'compute'] as const;
const PC1 = machineAccount({ id: 1, name: 'PC 1', clients: [...ALL] });
const NO_TPM = { secure: [{ kind: 'tpm' as const }] };
const PC2 = machineAccount({
  id: 2,
  name: 'PC 2',
  clients: ['everyday', 'maths', 'data', 'web', 'compute'],
  lacks: { ...NO_TPM, compute: [{ kind: 'gpu', minTier: 1 }] },
});

const chips = (type: string, machines: readonly MachineSummary[]) => {
  const row = portRows(machines).find((r) => r.client === type);
  return row ? chipsOf(row, machines).map((c) => [c.tone, c.name, c.why]) : [];
};

describe('who takes a type of client', () => {
  it('names each machine, with the reason of one that cannot, or can only in part', () => {
    expect(chips('web', [PC1, PC2])).toStrictEqual([
      ['on', 'PC 1', ''],
      ['on', 'PC 2', ''],
    ]);
    expect(chips('secure', [PC1, PC2])[1]).toStrictEqual(['no', 'PC 2', 'no TPM']);
    expect(chips('compute', [PC1, PC2])[1]).toStrictEqual(['part', 'PC 2', 'some jobs, no graphics card']);
  });

  it('says that a machine is not connected before it speaks of parts, and that one on its way up starts', () => {
    const out = { ...PC2, offline: 'cable out' };
    expect(chips('secure', [PC1, out])[1]).toStrictEqual(['off', 'PC 2', 'not connected']);
    expect(chips('web', [PC1, { ...out, phase: 'booting-os' }])[1]).toStrictEqual(['off', 'PC 2', 'starts']);
  });

  it('puts many machines together by what they do', () => {
    const more = Array.from({ length: 9 }, (_, i) => ({ ...PC2, id: i + 2, name: `PC ${i + 2}` }));
    expect(chips('secure', [PC1, ...more])).toStrictEqual([
      ['on', 'PC 1', ''],
      ['no', '9 machines', 'no TPM'],
    ]);
    expect(chips('web', [PC1, ...more])).toStrictEqual([['on', '10 machines', '']]);
  });

  it('says that a machine takes no clients', () => {
    expect(chips('web', [PC1, { ...PC2, drain: { left: 2 } }])[1]).toStrictEqual(['off', 'PC 2', 'takes no clients']);
  });
});

const sharing = (mode: 'on' | 'hand'): NonNullable<Snapshot['sharing']> => ({
  mode,
  split: { everyday: [1], maths: [1], data: [1], web: [1], secure: [1], compute: [1] },
  idle: null,
});

const at = (mode: 'on' | 'hand', over: Parameters<typeof balancerAccount>[0]): string => {
  const rackNet = { router: { ports: 4, used: 2 }, switches: [], balancer: balancerAccount(over), controllers: [] };
  return wayOf(snap({ sharing: sharing(mode), rackNet }));
};

describe('the way that is set', () => {
  it('is the load balancer only while it is installed and on', () => {
    expect(at('on', {})).toBe('router');
    expect(at('on', { owned: true, machine: 1 })).toBe('balancer');
    expect(at('on', { owned: true, machine: 1, off: true })).toBe('router');
    expect(at('hand', { owned: true, machine: 1 })).toBe('hand');
    const alone = snap({ sharing: sharing('on') });
    expect(wayOf(alone)).toBe('router');
  });
});

describe('the line on the parts', () => {
  it('names the first machine that gets no clients of some types, and the part to look for', () => {
    const none = { ...PC2, clients: PC2.clients.filter((c) => c !== 'compute') },
      machines = [PC1, none];
    expect(lackLine(portRows(machines), machines)).toStrictEqual({
      text: 'PC 2 gets no Secure and no Compute clients: it lacks the parts.',
      name: 'PC 2',
      machine: 2,
      kind: 'tpm',
    });
  });

  it('is silent when all machines do all the work, and for one that is off', () => {
    const off = { ...PC2, offline: 'off' };
    expect(lackLine(portRows([PC1, PC1]), [PC1, PC1])).toBeNull();
    expect(lackLine(portRows([PC1, off]), [PC1, off])).toBeNull();
  });
});

describe('the suggested split', () => {
  const split = { everyday: [1], maths: [2], data: [1], web: [2], secure: [1], compute: [1] };

  it('says what each machine takes', () => {
    const machines = [PC1, { ...PC2, clients: [] }];
    expect(splitAdvice(split, portRows(machines), machines)).toStrictEqual({
      text: 'PC 2 takes Calculation and Web. PC 1 keeps the rest.',
      done: false,
    });
    expect([
      isSuggested(split, 'web', 2),
      isSuggested(split, 'web', 1),
      isSuggested(undefined, 'web', 1),
    ]).toStrictEqual([true, false, false]);
  });

  it('is done once the table is split like that', () => {
    const machines: MachineSummary[] = [
      { ...PC1, clients: ['everyday', 'data', 'secure', 'compute'] },
      { ...PC2, clients: ['maths', 'web'] },
    ];
    expect(splitAdvice(split, portRows(machines), machines).done).toBe(true);
  });

  it('says that the machines share the types where a load balancer runs', () => {
    const machines = [PC1, PC2];
    expect(splitAdvice({ ...split, web: [1, 2] }, portRows(machines), machines).text).toBe(
      'All machines that can do a type share it.',
    );
  });
});
