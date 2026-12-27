import { describe, expect, it } from 'vitest';
import { must } from '@/core/render/must';
import { FORMS, STICKER, SPECS, solidsOf } from '../usbkey/dims';
import { halfAt } from '../usbkey/heaprest';
import { HEAP, HEAP_MAX, heapSlots, lieAt, slotFor } from './heapslots';
import type { Form, Lying, Slot } from './types';

const desk = (k: Lying, u: number, v: number): [number, number] => [
  k.x + u * Math.cos(k.a) - v * Math.sin(k.a),
  k.z + u * Math.sin(k.a) + v * Math.cos(k.a),
];
const isOn = (k: Lying, [x, z]: readonly [number, number]): boolean => {
  const [dx, dz] = [x - k.x, z - k.z],
    [c, s] = [Math.cos(k.a), Math.sin(k.a)];
  return halfAt(k.form, [dx * c + dz * s, dz * c - dx * s]) !== null;
};

/** The points of a key's label that say what its job is: its colour, its word. */
function label(k: Lying): [number, number][] {
  const { x, y, w, turn } = SPECS[k.form].sticker,
    out: [number, number][] = [];
  for (let i = 0; i <= 8; i++) {
    for (const j of [-0.5, 0, 0.3]) {
      const [a, b] = [(i / 8 - 0.5) * w * 0.94, j * w * STICKER * 0.9],
        north = y + a * Math.sin(turn) + b * Math.cos(turn);
      out.push(desk(k, x + a * Math.cos(turn) - b * Math.sin(turn), -north));
    }
  }
  return out;
}

const PAIRS = FORMS.flatMap((a) => FORMS.map((b): [Form, Form] => [a, b]));
/** The forms with which a key in place `over` lies on the label of one in place `under`. */
const covers = (over: Slot, under: Slot): string[] =>
  PAIRS.filter(([f, g]) => label(lieAt(under, g)).some((p) => isOn(lieAt(over, f), p))).map(
    ([f, g]) => `${f} at ${over.x} over ${g} at ${under.x}`,
  );

/** The corners of a key's boxes that are outside the heap's area. */
const outside = (k: Lying): [number, number][] =>
  solidsOf(k.form)
    .flatMap(({ x0, x1, y0, y1 }) => [desk(k, x0, -y0), desk(k, x1, -y0), desk(k, x0, -y1), desk(k, x1, -y1)])
    .filter(([x, z]) => x < HEAP.x0 || x > HEAP.x1 || z < HEAP.z0 || z > HEAP.z1);

describe('the places of the heap', () => {
  it('hold every key whole inside the area', () => {
    expect(heapSlots()).toHaveLength(HEAP_MAX);
    const lies = heapSlots().flatMap((s) => FORMS.map((f) => lieAt(s, f)));
    expect(lies.flatMap((k) => outside(k))).toStrictEqual([]);
  });

  it('let no key lie on what another one’s label says, whichever forms they have', () => {
    const slots = heapSlots(),
      covered = slots.flatMap((s) => slots.filter((t) => t !== s).flatMap((t) => covers(s, t)));
    expect(covered).toStrictEqual([]);
  });
});

describe('slotFor', () => {
  it('takes the first free place, so a small queue lies together', () => {
    expect(slotFor(new Set())).toBe(0);
    expect(slotFor(new Set([0, 2]))).toBe(1);
  });

  it('keeps clear of the key that a click takes, while it can', () => {
    const slots = heapSlots(),
      next = must(slots[0], 'the first place'),
      at = must(slots[slotFor(new Set([0]), 0)], 'a free place'),
      all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(Math.hypot(at.x - next.x, at.z - next.z)).toBeGreaterThan(600);
    // (place 5 is beside the first one: a key goes there when no other is free)
    const others = all.filter((i) => i !== 5);
    expect(slotFor(new Set(others), 0)).toBe(5);
  });

  it('gives -1 when every place is taken', () => {
    const all = new Set(heapSlots().keys());
    expect(slotFor(all)).toBe(-1);
  });
});
