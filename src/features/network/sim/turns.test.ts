// The turns of the machines while the router shares all clients (turns.ts).
import { describe, expect, it } from 'vitest';
import * as t from './turns';

/** Who takes each of `n` clients, out of these machines. */
function takers(turns: t.Turns, from: readonly t.Taker[], n: number): (number | null)[] {
  return Array.from({ length: n }, () => {
    const id = turns.pick(from),
      taker = from.find((x) => x.id === id);
    if (taker) {
      turns.took(taker);
    }
    return id;
  });
}
const PCS = [1, 2, 3].map((id) => ({ id, turns: 1 }));

describe('the turns', () => {
  it('go round', () => {
    expect(takers(new t.Turns(), PCS, 7)).toStrictEqual([1, 2, 3, 1, 2, 3, 1]);
  });

  it('pass over a machine that cannot take a client, which does not get them all when it is back', () => {
    const turns = new t.Turns();
    expect(takers(turns, PCS.slice(0, 2), 6)).toStrictEqual([1, 2, 1, 2, 1, 2]);
    const back = takers(turns, PCS, 6);
    expect(back.filter((id) => id === 3).length).toBeLessThanOrEqual(3);
    expect(new Set(back)).toStrictEqual(new Set([1, 2, 3]));
  });

  it('come more often to a server that counts for several PCs', () => {
    const got = takers(
      new t.Turns(),
      [
        { id: 1, turns: 1 },
        { id: 2, turns: 3 },
      ],
      8,
    );
    expect(got.filter((id) => id === 2)).toHaveLength(6);
  });

  it('nobody can take it', () => {
    expect(new t.Turns().pick([])).toBeNull();
  });
});
