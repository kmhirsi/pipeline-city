// A server's parts have words of their own: the PC's heatsink has clipped fans and its fan has a cable, a server's have neither.
import { describe, expect, it } from 'vitest';
import { SERVER_SPECS } from '@/features/board/sim/serverSpecs';
import { describeId, describeSpec } from './logic';
import { SERVER_PLAIN } from './logicServerDesc';
import { snap } from './testdata';

describe('the words of a server', () => {
  it.each(SERVER_SPECS.map((spec) => [spec.id, spec] as const))('%s has a line of its own', (_, spec) => {
    expect(describeSpec(spec).plain).toBe(SERVER_PLAIN[spec.slot]);
  });

  it('the chassis sends nobody to bigger cases, and the board has its line', () => {
    expect(describeId('case', snap({ caseTier: 4 }))?.plain).toMatch(/^A short server.*no graphics card\.$/u);
    expect(describeId('case', snap({ caseTier: 5 }))?.plain).toMatch(/^A deep server.*graphics cards\.$/u);
    expect(describeId('case', snap({ caseTier: 1 }))?.plain).toMatch(/bigger cases\.$/u);
    expect(describeId('board4')?.plain).toMatch(/^The board of a server/u);
  });
});
