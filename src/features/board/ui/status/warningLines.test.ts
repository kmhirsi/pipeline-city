import { describe, expect, it } from 'vitest';
import { alertOf } from '../../sim/alerts/words';
import { warningLines } from './warningLines';

const burns = (part: string, level: 'bad' | 'warn' = 'warn') =>
  alertOf({ id: 'burn', level, title: 'Memory burns out', text: '', fix: '', part });
const slow = alertOf({ id: 'slow', level: 'warn', title: 'Slowed by heat', text: '', fix: '' });

describe('the lines of the warnings', () => {
  it('are one for the same trouble at several parts, with a count', () => {
    const lines = warningLines([burns('dimm0'), burns('dimm1'), slow, burns('dimm2'), burns('dimm3')]);
    expect(lines.map((l) => [l.first.title, l.count])).toStrictEqual([
      ['Memory burns out', 4],
      ['Slowed by heat', 1],
    ]);
  });

  it('lead to the first part, or to the first that is bad', () => {
    expect(warningLines([burns('dimm0'), burns('dimm1')])[0]?.first.part).toBe('dimm0');
    expect(warningLines([burns('dimm0'), burns('dimm1', 'bad')])[0]?.first.part).toBe('dimm1');
  });
});
