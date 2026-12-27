import { describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { MachineSummary } from '@/worker/protocol';
import { platesOf } from './plates';

const server = (id: number, over: Partial<MachineSummary> = {}): MachineSummary =>
  machineAccount({ id, kind: 'server', name: `Server ${id - 2}`, rack: { id: 'half', unit: id }, ...over });
const PCS = [machineAccount({ id: 1 }), machineAccount({ id: 2 })];
const show = (machines: readonly MachineSummary[], inView: number): string[][] =>
  platesOf(machines, inView).map((p) => [p.name, p.word, p.tone]);

describe('the plates of the machines out of view', () => {
  it('a PC and one server alone have their own', () => {
    expect(show([...PCS, server(3)], 1)).toStrictEqual([
      ['PC 2', 'Running', 'ok'],
      ['Server 1', 'Running', 'ok'],
    ]);
  });

  it('the servers of a rack share one, which leads to the racks', () => {
    const fleet = [...PCS, server(3), server(4), server(5, { powered: false, phase: 'off' })];
    expect(show(fleet, 1)).toStrictEqual([
      ['PC 2', 'Running', 'ok'],
      ['Half rack', '2 of 3 servers on', 'idle'],
    ]);
    expect(platesOf(fleet, 1).map((p) => p.machine)).toStrictEqual([2, null]);
    // (the one in view has the large tag, and the rack still counts it)
    expect(show(fleet, 3)[2]).toStrictEqual(['Half rack', '2 of 3 servers on', 'idle']);
  });

  it('a server in trouble gives the rack its word', () => {
    const fleet = [
      server(3),
      server(4, { phase: 'off', powered: false, warnings: [{ kind: 'power', text: 'no supply has power' }] }),
      server(5),
    ];
    expect(show(fleet, 1)).toStrictEqual([['Half rack', 'Server 2: No power', 'bad']]);
    expect(platesOf(fleet, 1)[0]?.warnings).toStrictEqual(['Server 2: no supply has power']);
  });
});
