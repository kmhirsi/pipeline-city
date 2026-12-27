// The chassis of a server has words of its own: the PC's line sends the player to bigger cases, and a server has none.
import { describe, expect, it } from 'vitest';
import { describeId } from './logic';
import { snap } from './testdata';

describe('the words of a server', () => {
  it('the chassis sends nobody to bigger cases, and the board has its line', () => {
    expect(describeId('case', snap({ caseTier: 4 }))?.plain).toMatch(/^A short server.*no graphics card\.$/u);
    expect(describeId('case', snap({ caseTier: 5 }))?.plain).toMatch(/^A deep server.*graphics cards\.$/u);
    expect(describeId('case', snap({ caseTier: 1 }))?.plain).toMatch(/bigger cases\.$/u);
    expect(describeId('board4')?.plain).toMatch(/^The first server board/u);
  });
});
