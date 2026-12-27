// The port table in words: which machine gets each type of client, and what it lacks for them.
import { assert, describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { groupAfter, portRows } from './portTableModel';

const PC1 = machineAccount({ id: 1, clients: ['everyday', 'maths', 'data', 'secure', 'compute'] });
const PC2 = machineAccount({
  id: 2,
  clients: ['web'],
  slow: ['maths'],
  lacks: {
    secure: [{ kind: 'tpm' }, { kind: 'ecc' }],
    compute: [
      { kind: 'gpu', minTier: 1 },
      { kind: 'os', min: 4 },
      { kind: 'cores', min: 2 },
    ],
  },
});

describe('the port table', () => {
  const rows = portRows([PC1, PC2]);

  it('has the six types with their ports, and one machine on for each', () => {
    expect(rows.map((r) => [r.name, r.port, r.cells.map((c) => c.on)])).toStrictEqual([
      ['Everyday', 22, [true, false]],
      ['Calculation', 7070, [true, false]],
      ['Data', 5432, [true, false]],
      ['Web', 443, [false, true]],
      ['Secure', 8443, [true, false]],
      ['Compute', 9000, [true, false]],
    ]);
  });

  it('says what each machine lacks, in short words', () => {
    const lacks = Object.fromEntries(rows.map((r) => [r.client, r.cells.map((c) => c.lacks.join(', '))]));
    expect(lacks).toStrictEqual({
      everyday: ['', ''],
      maths: ['', ''],
      data: ['', ''],
      web: ['', ''],
      secure: ['', 'no TPM, no ECC memory'],
      compute: ['', 'no graphics card, no Multicore OS, one core only'],
    });
  });

  it('says that a machine with no maths chip is slow at the sums, which is no lack, and one with no AI card at Compute', () => {
    const fits = Object.fromEntries(rows.map((r) => [r.client, r.cells.map((c) => c.fit)]));
    const compute = portRows([machineAccount({ slow: ['compute'] })]).find((r) => r.client === 'compute');
    expect(compute?.cells[0]?.fit).toBe('Slow: no AI card');
    expect(fits).toMatchObject({
      everyday: ['Ready', 'Ready'],
      maths: ['Ready', 'Slow: no maths chip'],
      secure: ['Ready', 'No TPM, no ECC memory'],
    });
  });
});

describe('a type that several machines share', () => {
  const fleet = [
    machineAccount({ id: 1, clients: ['everyday', 'web'] }),
    machineAccount({ id: 2, clients: ['web', 'data'] }),
    machineAccount({ id: 3 }),
  ];
  const of = (client: string, out: number[] = []) => {
    const row = portRows(fleet, out).find((r) => r.client === client);
    assert.exists(row);
    return row;
  };

  it('says how many share it, or the one that has it', () => {
    expect([of('web').to, of('data').to]).toStrictEqual(['Shared by 2', 'PC 2']);
  });

  it('a click takes a machine in or out, and the last one stays', () => {
    expect(groupAfter(of('web'), 3)).toStrictEqual([1, 2, 3]);
    expect(groupAfter(of('web'), 1)).toStrictEqual([2]);
    expect(groupAfter(of('data'), 2)).toStrictEqual([2]);
  });

  it('a machine that the load balancer leaves out says so, in its groups alone', () => {
    expect(of('web', [2]).cells.map((c) => c.fit)).toStrictEqual(['Ready', 'Does not answer', 'Ready']);
    expect(of('data', [2]).cells.map((c) => c.fit)).toStrictEqual(['Ready', 'Ready', 'Ready']);
  });
});
