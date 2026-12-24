import { describe, expect, it } from 'vitest';
import { rng } from './plangrid';
import { atFloor, massOf } from './planmass';
import type * as massTypes from './planmass';

const LOT = { x0: 0, x1: 44, z0: 0, z1: 60 },
  STOREY = 3.8;

/** n towers of one style on the lot, 60 to 260 m high. */
function towers(style: 'glass' | 'grid', n = 400): massTypes.Tier[][] {
  const r = rng(5);
  return Array.from({ length: n }, () => {
    const h = atFloor(64 + r() * 200, STOREY);
    return massOf(LOT, r, { h, storey: STOREY, style, tower: true });
  });
}

/** A stage's shorter side. */
const short = (t: massTypes.Tier): number => Math.min(t.x1 - t.x0, t.z1 - t.z0);

/** Each stage over the first with the one under it. */
const pairs = (tiers: massTypes.Tier[]): [massTypes.Tier, massTypes.Tier][] =>
  tiers.slice(1).map((t, i) => [t, tiers[i] ?? t]);

/** How far a stage is set in from the one under it, at its nearest side (m). */
const setIn = ([t, below]: [massTypes.Tier, massTypes.Tier]): number =>
  Math.min(t.x0 - below.x0, below.x1 - t.x1, t.z0 - below.z0, below.z1 - t.z1);

/** How far a height is from a whole number of storeys. */
const offFloor = (y: number): number => Math.abs(y / STOREY - Math.round(y / STOREY));

/** The top of a building's street wall, and of its last stage. */
const wallTop = (tiers: massTypes.Tier[]): number => tiers[0]?.y1 ?? 0;
const top = (tiers: massTypes.Tier[]): number => tiers.at(-1)?.y1 ?? 0;

describe("a building's stages (massOf)", () => {
  it('builds a low building, and one on a narrow lot, as one sheer box on its lot', () => {
    const r = rng(1);
    expect(massOf(LOT, r, { h: 19.2, storey: 3.2, style: 'tile', tower: false })).toStrictEqual([
      { ...LOT, y0: 0, y1: 19.2 },
    ]);
    expect(massOf({ ...LOT, x1: 14 }, r, { h: 48, storey: 3.2, style: 'tile', tower: false })).toHaveLength(1);
    expect(massOf({ ...LOT, x1: 16 }, r, { h: 96, storey: 3.2, style: 'tile', tower: true })).toHaveLength(1);
  });

  it('stands every stage on the one below, inside it, never too thin, the last one up to a whole storey', () => {
    const all = [...towers('grid'), ...towers('glass')],
      stages = all.flat(),
      steps = all.flatMap((tiers) => pairs(tiers));
    expect(all.map((tiers) => tiers[0])).toStrictEqual(all.map((tiers) => ({ ...LOT, y0: 0, y1: wallTop(tiers) })));
    expect(Math.min(...stages.map((t) => t.y1 - t.y0))).toBeGreaterThanOrEqual(STOREY - 1e-6);
    expect(Math.min(...stages.map((t) => short(t)))).toBeGreaterThanOrEqual(10);
    expect(steps.every(([t, below]) => t.y0 === below.y1)).toBe(true);
    // (set in on every side: a stage flush with the one below would lie in its parapet's face)
    expect(Math.min(...steps.map((s) => setIn(s)))).toBeGreaterThan(1);
    expect(Math.max(...all.map((tiers) => offFloor(top(tiers))))).toBeLessThan(1e-6);
  });

  it('steps a masonry tower back from a street wall on its whole lot; most glass towers are sheer or a slab on a low base', () => {
    const stone = towers('grid'),
      glass = towers('glass');
    // every stone tower steps back, and its street wall is at least five storeys
    expect(Math.min(...stone.map((t) => t.length))).toBeGreaterThanOrEqual(2);
    expect(Math.min(...stone.map((t) => wallTop(t)))).toBeGreaterThanOrEqual(STOREY * 5);
    expect(stone.filter((t) => t.length >= 4).length).toBeGreaterThan(stone.length * 0.4);
    expect(glass.filter((t) => t.length === 1).length).toBeGreaterThan(glass.length * 0.4);
    expect(Math.max(...glass.map((t) => t.length))).toBe(2);
  });

  it('steps a brick block of some height back near its top, more than a third of the time, and never a concrete one', () => {
    const r = rng(9),
      ask = { h: 51.2, storey: 3.2, tower: false },
      brick = Array.from({ length: 300 }, () => massOf(LOT, r, { ...ask, style: 'tile' }));
    expect(brick.filter((t) => t.length > 1).length).toBeGreaterThan(100);
    expect(Math.min(...brick.map((t) => wallTop(t)))).toBeGreaterThanOrEqual(51.2 - 3.2 * 6);
    expect(massOf(LOT, r, { ...ask, style: 'band' })).toHaveLength(1);
  });
});
