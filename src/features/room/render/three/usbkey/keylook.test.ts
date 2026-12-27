import { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { FORMS, TAIL_MIN, TIP, formOf, solidsOf } from './dims';
import { KIND_IDS, lookOf } from './kinds';
import { PortKey } from './live';
import { keyGeos } from './model';

describe('the form of a key', () => {
  it('is the vault for a Secure job, and for no other', () => {
    const ids = Array.from({ length: 40 }, (_, i) => i);
    expect(new Set(ids.map((id) => formOf(id, 'secure')))).toStrictEqual(new Set(['vault']));
    expect(ids.map((id) => formOf(id, 'log'))).not.toContain('vault');
  });

  it('differs over five keys in a row, and stays with its key', () => {
    const five = [10, 11, 12, 13, 14].map((id) => formOf(id, 'log'));
    expect(new Set(five).size).toBe(5);
    expect([10, 11, 12, 13, 14].map((id) => formOf(id, 'db'))).toStrictEqual(five);
  });
});

describe('the look of a key', () => {
  it('names the job’s kind by its type, else by its class', () => {
    expect(lookOf({ id: 3, type: 'scan', cls: 'scan' }).kind).toBe('scan');
    expect(lookOf({ id: 3, type: 'page', cls: 'web' }).kind).toBe('web');
    expect(lookOf({ id: 3, type: 'page' }).kind).toBe('other');
  });

  it.each(FORMS)('has a connector whose tip is where the port wants it, near and from afar (%s)', (form) => {
    const ends = [true, false].map((near) => {
      const { all } = keyGeos({ form, kind: 'log', no: 7 }, near);
      all.computeBoundingBox();
      return all.boundingBox;
    });
    for (const box of ends) {
      expect(box?.max.x).toBeCloseTo(TIP, 0);
      expect(box?.min.x).toBeGreaterThanOrEqual(TAIL_MIN);
    }
    expect(Math.min(...solidsOf(form).map((b) => b.x0))).toBeGreaterThanOrEqual(TAIL_MIN);
  });

  it('has one picture a kind', () => {
    expect(new Set(KIND_IDS).size).toBe(12);
  });
});

const inside = (k: PortKey): boolean => k.g.getObjectByName('key inside')?.visible === true;

describe('the key in the port', () => {
  const frame = { does: 'ingesting', powered: true, t: 1, px: 0.1, lens: false } as const;

  it('works while a program loads, and rests with no power', () => {
    const k = new PortKey({ form: 'vault', kind: 'secure', no: 1 });
    k.step(frame);
    expect(k.busy).toBe(true);
    k.step({ ...frame, powered: false });
    expect(k.busy).toBe(false);
  });

  it('shows its board from near, and in the data overlay from further away', () => {
    const k = new PortKey({ form: 'slim', kind: 'log', no: 1 });
    k.step(frame);
    expect(inside(k)).toBe(false);
    k.step({ ...frame, px: 0.2, lens: true });
    expect(inside(k)).toBe(true);
    k.step(frame);
    expect(inside(k)).toBe(false);
    k.step({ ...frame, px: 1 });
    expect(inside(k)).toBe(true);
    expect(k.g.children.some((o) => o instanceof Mesh)).toBe(true);
  });
});
