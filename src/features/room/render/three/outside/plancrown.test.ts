import { describe, expect, it } from 'vitest';
import { crownOf } from './plancrown';
import type * as crownTypes from './plancrown';
import { rng } from './plangrid';

type Crown = crownTypes.Crown;
const STYLES = ['glass', 'grid', 'tile', 'band'] as const;

/** A building of one tier and its top: w wide, d deep, h high. */
interface Topped {
  style: (typeof STYLES)[number];
  w: number;
  d: number;
  h: number;
  seed: number;
  crown: Crown;
}

/** n buildings of every style from one stream, `least` to `least + 32` m wide and deep, their heights from `low` up to `low + span`, each with its top. */
function sample(n: number, [low, span]: readonly [number, number], least = 12): Topped[] {
  const r = rng(11),
    out: Topped[] = [];
  for (let i = 0; i < n; i++) {
    const style = STYLES[i % STYLES.length] ?? 'glass',
      [w, d, h] = [least + r() * 32, least + r() * 32, low + r() * r() * span],
      seed = Math.floor(r() * 1e6);
    out.push({
      style,
      w,
      d,
      h,
      seed,
      crown: crownOf({ tiers: [{ x0: 0, x1: w, z0: 0, z1: d, y1: h }], style, seed }),
    });
  }
  return out;
}

/** How many of the buildings wear each top. */
function census(all: readonly Topped[]): Map<Crown, number> {
  const counts = new Map<Crown, number>();
  for (const { crown } of all) {
    counts.set(crown, (counts.get(crown) ?? 0) + 1);
  }
  return counts;
}

/** The tops that are a shape of their own, not a flat roof under its plant. */
const SHAPED: ReadonlySet<Crown> = new Set(['slant', 'fins', 'tiara', 'lantern']);
const isMast = ({ crown }: Topped): boolean => crown === 'mast' || crown === 'twin';
const narrow = ({ w, d }: Topped): boolean => Math.min(w, d) < 8;
const squareness = ({ w, d }: Topped): number => Math.max(w, d) / Math.min(w, d);

describe('a building top (crownOf)', () => {
  const towers = sample(8000, [61, 219]);

  it('is the same each time for the same building', () => {
    expect(sample(300, [61, 219]).map((t) => t.crown)).toStrictEqual(towers.slice(0, 300).map((t) => t.crown));
  });

  it('leaves a low building its roof, but for an old water tank now and then', () => {
    const tops = census(sample(2000, [12, 48]));
    expect([...tops.keys()].toSorted()).toStrictEqual(['none', 'tank']);
    expect(tops.get('tank')).toBeLessThan(2000 * 0.12);
  });

  it('spreads the towers over many tops, most of them flat: a slant, two fins or an open frame on few, a mast on few', () => {
    const counts = census(towers),
      shaped = towers.filter((t) => SHAPED.has(t.crown));
    expect(counts.size).toBeGreaterThanOrEqual(12);
    expect(Math.max(...counts.values()) / towers.length).toBeLessThan(0.32);
    // (a modern skyline: a shaped head on some towers, never on most)
    expect(shaped.length / towers.length).toBeLessThan(0.25);
    expect(towers.filter((t) => isMast(t)).length / towers.length).toBeLessThan(0.08);
    expect(counts.get('none')).toBeUndefined();
    expect(counts.get('spire')).toBeUndefined();
  });

  it('fits the top to its tower: a mast on a high one, two fins on one not too long, a tank on stone, brick or concrete', () => {
    const finned = towers.filter((t) => t.crown === 'fins'),
      tanks = towers.filter((t) => t.crown === 'tank');
    expect(Math.min(...towers.filter((t) => isMast(t)).map((t) => t.h))).toBeGreaterThan(150);
    expect(Math.max(...finned.map((t) => squareness(t)))).toBeLessThanOrEqual(2.2);
    expect(tanks.map((t) => t.style)).not.toContain('glass');
    expect(
      new Set(
        sample(2000, [61, 219], 4)
          .filter((t) => narrow(t))
          .map((t) => t.crown),
      ),
    ).toStrictEqual(new Set(['flat']));
  });
});
