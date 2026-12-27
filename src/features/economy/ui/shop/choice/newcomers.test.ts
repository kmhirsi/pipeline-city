import { describe, expect, it } from 'vitest';
import { LEVELS } from '@/features/economy/sim/levels';
import { newcomers } from './newcomers';

describe('the makers that come to the shop', () => {
  const come = LEVELS.map((l) => ({ level: l.level, makers: newcomers(l.unlocks).map((x) => x.maker) }));

  it('are introduced one at a time, none while the tutorial leads', () => {
    expect(come.filter((x) => x.makers.length > 0)).toStrictEqual([
      { level: 6, makers: ['tsugi'] },
      { level: 7, makers: ['kame'] },
      { level: 11, makers: ['hanabi'] },
      { level: 12, makers: ['hiroba'] },
      { level: 13, makers: ['suzume'] },
    ]);
  });

  it('a later part of the same maker brings no second card', () => {
    expect(newcomers(['ssds2k', 'gpu2z'])).toStrictEqual([]);
  });
});
