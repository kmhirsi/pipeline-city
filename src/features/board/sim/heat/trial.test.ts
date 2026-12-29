// A change tried on a copy of the machine, and the heat of the two sides of the radiator.
import { assert, describe, expect, it } from 'vitest';
import type { Board } from '../board';
import { withRadiatorAt } from '../radiatorMove';
import { CASE_TIERS, caseMounts } from '../specs';
import type * as trialTypes from './trial';
import { fullLoad, loopOpen, withPart } from './trial';

/** A machine with a liquid loop and a fan of the case's size on every mount, all plugged. */
function looped(caseTier: number, card = false): trialTypes.Build {
  const size = CASE_TIERS[caseTier]?.fanSize ?? 0,
    mounts = caseMounts(caseTier),
    parts: [string, string][] = [
      ['cpu0', 'cpu3'],
      ['dimm0', 'ram1'],
      ['atx0', 'psu3'],
      ...(card ? ([['pcie0', 'gpu1']] satisfies [string, string][]) : []),
      ['cooler0', 'cooler2'],
      ['rad-front', 'rad1'],
      ...mounts.map((m): [string, string] => [m, `fan${size}`]),
    ];
  const board: Board = {
    tier: 2,
    caseTier,
    nextId: 90,
    devices: parts.map(([slot, spec], i) => ({ id: `dev${i + 1}`, slot, spec })),
  };
  return {
    board,
    cables: { sysfan: true, cpufan: true, ...Object.fromEntries(mounts.map((m) => [`fan:${m}`, true])) },
  };
}

/** The fans of one case that do not fit in the other. */
const stray = (from: number, to: number): number =>
  CASE_TIERS[from]?.fanSize === CASE_TIERS[to]?.fanSize ? 0 : caseMounts(from).length;

describe('a part tried on a copy', () => {
  it('goes in the place of the one there, and leaves the real machine alone', () => {
    const was = looped(2),
      r = withPart(was, 'cpu1', 'cpu0');
    assert(r.ok);
    const there = r.board.devices.filter((d) => d.slot === 'cpu0');
    expect(there).toHaveLength(1);
    expect(there[0]?.spec).toBe('cpu1');
    expect(was.board.devices[0]?.spec).toBe('cpu3');
  });

  it('is refused by the rules of the game: the size, the watts, the case', () => {
    const m = looped(2);
    expect(withPart(m, 'ram1', 'cpu0').ok).toBe(false);
    expect(withPart(m, 'psu0', 'atx0').ok).toBe(false);
    expect(withPart(m, 'case0', 'case').ok).toBe(false);
  });

  it('says how many fans come off, and when a pump has no radiator', () => {
    const m = looped(2),
      bigger = withPart(m, 'case3', 'case');
    assert(bigger.ok);
    expect(bigger.stray).toBe(stray(2, 3));
    expect(loopOpen(m.board)).toBe(false);
    expect(loopOpen({ ...m.board, devices: m.board.devices.filter((d) => d.slot !== 'rad-front') })).toBe(true);
  });
});

/** How much warmer each thing is with the radiator at the top. */
const rises = (m: trialTypes.Build): number[] => {
  const front = fullLoad(m, 24),
    top = fullLoad({ ...m, board: withRadiatorAt(m.board, 'top') }, 24);
  return (['cpu', 'ram', 'vrm', 'gpu'] as const).map((k) => (top?.[k] ?? 0) - (front?.[k] ?? 0));
};

describe('the radiator at the top against the front, at full load', () => {
  it.each([1, 2, 3])(
    'case %i with a card: the processor is warmer, the memory and the regulator are cooler',
    (tier) => {
      const [cpu = 0, ram = 0, vrm = 0, gpu = 0] = rises(looped(tier, true));
      expect(cpu).toBeGreaterThan(1);
      expect(cpu).toBeLessThan(4);
      expect(Math.max(ram, vrm)).toBeLessThan(-2);
      expect(Math.abs(gpu)).toBeLessThan(0.5);
    },
  );

  it('without a card the air in the case is not warm: the processor stays the same', () => {
    const [cpu = 9, ram = 0] = rises(looped(2));
    expect(Math.abs(cpu)).toBeLessThan(1);
    expect(ram).toBeLessThan(-1);
  });
});
