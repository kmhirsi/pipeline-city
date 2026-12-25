import { describe, expect, it } from 'vitest';
import { HeldName } from './perfHold';

const ram = { id: 'ram', reason: 'r' },
  cpu = { id: 'cpu', reason: 'c' };

describe('the name of the bottleneck', () => {
  it('stays four seconds before another takes its place', () => {
    const name = new HeldName();
    const seen = [
      name.take(ram, true, 0),
      name.take(cpu, true, 1000),
      name.take(null, true, 3900),
      name.take(cpu, true, 4000),
      name.take(ram, true, 7900),
      name.take(null, true, 8000),
    ];
    expect(seen).toStrictEqual([ram, ram, ram, cpu, cpu, null]);
  });

  it('shows at once after a time with none, with its newest reason', () => {
    const name = new HeldName(),
      later = { id: 'ram', reason: 'more' };
    expect(name.take(null, true, 0)).toBeNull();
    expect(name.take(ram, true, 10)).toBe(ram);
    expect(name.take(later, true, 20)).toBe(later);
    // (the new reason does not start the time again)
    expect(name.take(cpu, true, 4010)).toBe(cpu);
  });

  it('goes at once when the PC goes off', () => {
    const name = new HeldName();
    name.take(ram, true, 0);
    expect(name.take(ram, false, 5)).toBeNull();
  });
});
