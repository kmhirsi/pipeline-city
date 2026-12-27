// The port table in words: which machine gets each type of client, and what it lacks for them.
import { describe, expect, it } from 'vitest';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { portRows } from './portTableModel';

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

  it('says that a machine with no maths chip is slow at the sums, which is no lack', () => {
    const fits = Object.fromEntries(rows.map((r) => [r.client, r.cells.map((c) => c.fit)]));
    expect(fits).toMatchObject({
      everyday: ['Ready', 'Ready'],
      maths: ['Ready', 'Slow: no maths chip'],
      secure: ['Ready', 'No TPM, no ECC memory'],
    });
  });
});
