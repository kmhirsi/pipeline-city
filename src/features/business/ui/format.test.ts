import { describe, expect, it } from 'vitest';
import * as fmt from './format';

describe('the numbers on the laptop', () => {
  it('money is whole dollars from ten up, with cents below, short from a hundred thousand up', () => {
    expect([0, 12.4, 1234, 99_999, 176_400, 1_646_711, 25_000_000].map((n) => fmt.dollars(n))).toStrictEqual([
      '$0',
      '$12',
      '$1,234',
      '$99,999',
      '$176k',
      '$1.65M',
      '$25.0M',
    ]);
    expect(fmt.dollars(-165)).toBe('−$165');
    expect([-0.2, 0.004, 5.6, 9.99, 10.4].map((n) => fmt.dollars(n))).toStrictEqual([
      '−$0.20',
      '$0',
      '$5.60',
      '$9.99',
      '$10',
    ]);
  });

  it('a gain has its sign, and the large figures are short sooner', () => {
    expect(fmt.gain(90)).toBe('+$90');
    expect(fmt.gain(-90)).toBe('−$90');
    expect(fmt.shortGain(49_403)).toBe('+$49k');
    expect(fmt.short(-12_000)).toBe('−$12k');
    expect(fmt.short(9999)).toBe('$9,999');
    expect(fmt.short(999_900)).toBe('$1.00M');
  });

  it('requests have two digits under one', () => {
    expect([0.114, 0.999, 2.04, -0.2].map((n) => fmt.rate(n))).toStrictEqual(['0.11', '1.0', '2.0', '−0.20']);
    expect(fmt.moreRate(0.5)).toBe('+0.50');
  });

  it('a time is at least a minute, and a bar stays in its box', () => {
    expect(fmt.minutes(0.2)).toBe('1 min');
    expect(fmt.width(1.4)).toStrictEqual({ width: '100.0%' });
    expect(fmt.width(-1)).toStrictEqual({ width: '0.0%' });
    expect(fmt.change(0.3)).toBe('+30%');
  });

  it('data is in megabytes, then in gigabytes', () => {
    expect([0.2, 640, 2400].map((n) => fmt.megabytes(n))).toStrictEqual(['1 MB', '640 MB', '2.4 GB']);
  });
});
