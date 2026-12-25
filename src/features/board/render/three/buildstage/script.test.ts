// The rows of a job's script (`script.ts`): the cables that play together.
import { describe, expect, it } from 'vitest';
import type { ScriptStep } from '@/features/board/sim/buildscript';
import { rows } from './script';

const step = (kind: ScriptStep['kind'], node: string) => ({ kind, node });

describe('the rows of a script', () => {
  it('cable steps of one kind behind each other are one row; any other step stands alone, in the same order', () => {
    const script = [
      step('door-open', 'side'),
      step('cable-out', 'cable:pcie'),
      step('cable-out', 'cable:pcie2'),
      step('part-out', 'dev:1'),
      step('put-back', 'dev:2'),
      step('put-back', 'dev:3'),
      step('cable-in', 'cable:pcie'),
      step('cable-run', 'cable:video'),
    ];
    expect(rows(script).map((r) => r.map((s) => s.node))).toStrictEqual([
      ['side'],
      ['cable:pcie', 'cable:pcie2'],
      ['dev:1'],
      ['dev:2'],
      ['dev:3'],
      ['cable:pcie'],
      ['cable:video'],
    ]);
  });
});
