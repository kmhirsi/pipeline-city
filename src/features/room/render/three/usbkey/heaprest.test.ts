import { describe, expect, it } from 'vitest';
import { Prng } from '@/core/sim/prng';
import { heapSlots, lieAt } from '../room3d/heapslots';
import { FORMS, SPECS } from './dims';
import { restAll, restOf } from './heaprest';
import type { Form, Lying, Rest } from './types';

const flat = (form: Form, [x, z, a]: readonly [number, number, number] = [0, 0, 0]): Lying => ({ x, z, a, form });

/** The ten keys of a full heap, in an order and of forms by chance. */
function heap(rnd: Prng): Lying[] {
  const order = heapSlots()
    .map((s) => ({ s, by: rnd.next() }))
    .toSorted((a, b) => a.by - b.by);
  return order.map(({ s }) => lieAt(s, FORMS[Math.floor(rnd.next() * FORMS.length)] ?? 'slim'));
}

/** The height of a key's middle plane at the point (u, v) of it. */
const at = (r: Rest, u: number, v: number): number => r.y + r.p * u + r.r * v;

describe('a key at rest', () => {
  it.each(FORMS)('lies flat on the bare desk, on its body or the cover round it (%s)', (form) => {
    const r = restOf(flat(form), []);
    expect(Math.abs(r.p)).toBeLessThan(0.05);
    expect(Math.abs(r.r)).toBeLessThan(0.02);
    expect(r.y - SPECS[form].body.z).toBeLessThan(25);
  });

  it('leans on the key under it and still touches the desk', () => {
    const under = restOf(flat('vault'), []),
      r = restOf(flat('slim', [420, 0, Math.PI / 2]), [under]);
    expect(r.y).toBeGreaterThan(SPECS.slim.body.z + 40);
    const { x0, x1, y0, y1, z } = SPECS.slim.body,
      low = Math.min(...[x0, x1].flatMap((u) => [y0, y1].map((v) => at(r, u, -v) - z)));
    expect(low).toBeGreaterThan(-1);
  });

  it('is never steep, never in the desk, never high up, in any full heap', () => {
    const rnd = new Prng(11);
    for (let i = 0; i < 12; i++) {
      for (const r of restAll(heap(rnd))) {
        const { x0, x1, y0, y1, z } = SPECS[r.form].body;
        expect(Math.abs(r.p)).toBeLessThanOrEqual(0.321);
        expect(Math.abs(r.r)).toBeLessThanOrEqual(0.201);
        expect(Math.min(...[x0, x1].flatMap((u) => [y0, y1].map((v) => at(r, u, v) - z)))).toBeGreaterThan(-1);
        expect(r.y).toBeLessThan(460);
      }
    }
  });
});
