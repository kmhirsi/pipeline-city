// The places in the racks: what stands where, and why something cannot (racks.ts).
import { describe, expect, it } from 'vitest';
import { Racks } from './racks';

/** Machine 1 is a short server, machine 2 a deep one. */
const depthOf = (machine: number): number => (machine === 2 ? 610 : 400);
const SHORT = { kind: 'server', machine: 1 } as const;
const DEEP = { kind: 'server', machine: 2 } as const;

const both = (): Racks => {
  const r = new Racks(depthOf);
  r.place('half');
  r.place('full');
  return r;
};
const no = (reason: string): { ok: false; reason: string } => ({ ok: false, reason });

describe('the racks', () => {
  it('have the kind for the name of the first one, and then a number', () => {
    const r = new Racks(depthOf);
    expect(r.add(SHORT, { rack: 'half' })).toStrictEqual(no('there is no half rack'));
    expect(r.add(SHORT, { rack: 'rack3' })).toStrictEqual(no('there is no 3rd rack'));
    r.place('full');
    r.place('full', 'a');
    r.place('half');
    r.place('full', null);
    expect(r.list.map(({ id, kind, place }) => [id, kind, place])).toStrictEqual([
      ['full', 'full', 'c'],
      ['rack2', 'full', 'a'],
      ['half', 'half', 'under'],
      ['rack4', 'full', null],
    ]);
    expect(r.add(DEEP, { rack: 'rack2', unit: 35 })).toMatchObject({ ok: true });
    expect(r.serverAt(2)?.rack).toBe('rack2');
    expect(r.add(SHORT, { rack: 'rack2', unit: 36 })).toStrictEqual(no('the 2nd rack has units 1 to 36'));
  });

  it('put servers at the foot and cable gear at the top', () => {
    const r = both();
    const units = [
      r.add({ kind: 'patch' }, { rack: 'half' }),
      r.add({ kind: 'switch' }, { rack: 'half' }),
      r.add(SHORT, { rack: 'half' }),
      r.add({ kind: 'battery' }, { rack: 'half' }),
    ];
    expect(units).toMatchObject([{ unit: 9 }, { unit: 8 }, { unit: 1 }, { unit: 3 }]);
    expect(r.at('half', 2)?.machine).toBe(1);
    expect(r.at('half', 5)).toBeNull();
    expect(r.serverAt(1)).toMatchObject({ rack: 'half', gear: { unit: 1 } });
  });

  it('refuse a unit that is taken, one that is not there, and gear that finds no place', () => {
    const r = both();
    r.add({ kind: 'battery' }, { rack: 'half', unit: 4 });
    expect(r.add(SHORT, { rack: 'half', unit: 3 })).toStrictEqual(no('unit 4 has a battery supply in it'));
    expect(r.add(SHORT, { rack: 'half', unit: 9 })).toStrictEqual(no('the half rack has units 1 to 9'));
    for (const unit of [1, 6, 8]) {
      r.add({ kind: 'battery' }, { rack: 'half', unit });
    }
    expect(r.add(SHORT, { rack: 'half' })).toStrictEqual(no('the half rack has no free place for a server (2 units)'));
    expect(r.add({ kind: 'blank' }, { rack: 'half' })).toMatchObject({ ok: true, unit: 3 });
  });

  it('take a deep server in the full rack only', () => {
    const r = both();
    const put = r.add(DEEP, { rack: 'full' });
    expect(put).toMatchObject({ ok: true, unit: 1 });
    expect(r.move(1, { rack: 'half' })).toStrictEqual(
      no('this server is 610 mm deep: too deep for the half rack, which takes 400 mm'),
    );
    expect(r.where(1)?.rack).toBe('full');
  });

  it('move gear by one unit, and from one rack to the other', () => {
    const r = both();
    r.add(SHORT, { rack: 'half' });
    expect(r.move(1, { rack: 'half', unit: 2 })).toStrictEqual({ ok: true, unit: 2 });
    expect(r.move(1, { rack: 'full', unit: 20 })).toStrictEqual({ ok: true, unit: 20 });
    expect(r.gearOf('half')).toStrictEqual([]);
    expect(r.move(7, { rack: 'full' }).ok).toBe(false);
  });

  it('give gear back, but not a server; an id is never used again', () => {
    const r = both();
    r.add({ kind: 'blank' }, { rack: 'half' });
    r.add(SHORT, { rack: 'half' });
    expect(r.remove(1)).toStrictEqual({ ok: true, kind: 'blank' });
    expect(r.remove(2).ok).toBe(false);
    expect(r.add({ kind: 'blank' }, { rack: 'half' })).toMatchObject({ id: 3 });
  });
});
