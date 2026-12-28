import { describe, expect, it } from 'vitest';
import type { Snapshot } from '@/worker/game/game';
import { snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { levelRows } from '../../sim/levels';
import { levelBar } from './leveluiBar';
import type { LevelGoal } from './leveluiGoal';
import { projectOf } from './leveluiProjects';

type Level = Snapshot['level'];
type Row = Level['upcoming'][number];

const bar = (o: Partial<Level>) => levelBar(snap({ level: { ...snap().level, ...o } }));

/** The goal the bar shows; fails the test when it shows none. */
function goal(o: Partial<Level>): LevelGoal {
  const g = bar(o).goal;
  if (!g) {
    throw new Error('expected a goal');
  }
  return g;
}

const rackOffer = (id: string): Snapshot['purchases'][number] => ({
  id,
  name: id,
  kind: 'rack',
  price: 120_000,
  affordable: false,
});

/** The goal of a player with two strong PCs and $20,000; `next` is null at the last level. */
function goalAt(next: number | null, purchases: Snapshot['purchases'], full = {}): LevelGoal | null | undefined {
  const s = snap({ level: { ...snap().level, level: 16, next }, purchases, money: 20_000 });
  const power = {
    ...s.site.power,
    full: { part: 0.17, needs: 'more' as const, minutes: 0, goalMinutes: 5, at: null, ...full },
  };
  const at = { ...s, site: { ...s.site, power } };
  return next === null ? levelBar(at).goal : projectOf(at, [machineAccount(), machineAccount({ id: 2 })]);
}

/** The levels with one row changed. */
function rowsWith(level: number, o: Partial<Row>): Row[] {
  const rows = levelRows();
  const row = rows[level - 1];
  if (row) {
    rows[level - 1] = { ...row, ...o };
  }
  return rows;
}

describe('the next goal', () => {
  it('says how many clients are left and the two unlocks a player waits for', () => {
    const o = { level: 4, clientBase: 9.4, floor: 9, next: 40 };
    expect(goal(o)).toStrictEqual({ need: '31 clients to Level 5', gain: 'Tiny-5F CPU, DDR4 128K memory' });
    expect(bar(o).label).toBe('9 / 40'); // the two numbers agree: 9 and 31 are 40
  });

  it('counts one client as one, and never says 0 before the level comes', () => {
    expect(goal({ level: 1, clientBase: 2.2, next: 3 }).need).toBe('1 client to Level 2');
    expect(goal({ level: 1, clientBase: 3, next: 3 }).need).toBe('1 client to Level 2');
  });

  it('names the new PC at the level before it opens, then says what is left to save while there is one PC', () => {
    expect(goal({ level: 9, clientBase: 300, floor: 285, next: 355 }).gain).toMatch(/^New PC, /u);
    const level = { ...snap().level, level: 10, next: 425 };
    const offer: Snapshot['purchases'][number] = {
      id: 'pc2',
      name: 'New PC',
      kind: 'pc',
      price: 50_000,
      affordable: false,
    };
    const goalWith = (purchases: Snapshot['purchases'], money: number) =>
      projectOf(snap({ level, purchases, money }), []);
    expect(goalWith([offer], 12_300)).toStrictEqual({
      need: 'Save for one more PC',
      gain: '$12,300 of $50,000',
      at: 'pc2',
      price: 50_000,
      ready: false,
    });
    expect(goalWith([{ ...offer, affordable: true }], 70_000)?.need).toBe('You can buy one more PC');
    const two = [machineAccount(), machineAccount({ id: 2 })];
    expect(projectOf(snap({ level, purchases: [offer], money: 9 }), two)).toBeNull();
    expect(goalWith([{ ...offer, locked: { level: 10, name: 'Tech Quarter' } }], 9)).toBeNull();
    // (the level bar goes on with the clients)
    expect(levelBar(snap({ level, purchases: [offer], money: 9 })).goal?.need).toMatch(/clients to Level 11$/u);
  });

  it('is a rack while there is none; at the last level a full rack, then a room at its best', () => {
    const half = { need: 'Save for a half rack', gain: '$20,000 of $120,000' };
    expect(goalAt(1700, [rackOffer('rack1')])).toMatchObject(half);
    expect(goalAt(1700, [rackOffer('rack2')])).toBeNull();
    expect(goalAt(null, [rackOffer('rack2')])?.need).toBe('Save for a full rack');
    // (no number: how far the room is shows after the end)
    expect(goalAt(null, [])).toStrictEqual({ need: 'Get the most out of this room', gain: '' });
    const best = { need: 'Your room is running at its best. Keep it up.', gain: '' };
    expect(goalAt(null, [rackOffer('rack2')], { needs: 'hold' })).toStrictEqual(best);
    expect(goalAt(null, [], { needs: 'profit', minutes: 2 })).toStrictEqual({
      need: 'Earn a steady profit',
      gain: '2 of 5 minutes',
    });
    expect(goalAt(null, [], { at: 9 })?.need).toBe('The last goal is reached');
  });

  it('a level that unlocks nothing promises its pay, or nothing', () => {
    const l = { level: 4, clientBase: 9, next: 40, payMul: 1 };
    const paid = rowsWith(5, { unlocks: [], payMul: 1.5 });
    const same = rowsWith(5, { unlocks: [], payMul: 1 });
    expect(goal({ ...l, upcoming: paid }).gain).toBe('bigger payouts');
    expect(goal({ ...l, upcoming: same }).gain).toBe('');
  });

  it('never promises an item that is only planned', () => {
    const o = { level: 14, clientBase: 800, next: 900 };
    expect(goal(o).gain).toBe('Tiny-OoO-W CPU, DDR4 RDIMM 256K memory');
    const unlocks = [{ id: 'board4', name: 'Server board', kind: 'board', planned: true }];
    expect(goal({ ...o, upcoming: rowsWith(15, { unlocks }) }).gain).not.toContain('Server');
  });

  it('is one short line at every level, with no brackets', () => {
    const rows = levelRows();
    for (const r of rows.slice(1)) {
      const g = goal({ level: r.level - 1, clientBase: r.threshold - 2, next: r.threshold });
      expect(g.gain).not.toBe('');
      expect(`${g.need}: ${g.gain}`).toMatch(/^[^(]{1,62}$/u); // what a 390 px phone and a 1600 px bar have room for
    }
  });

  it('the sandbox has no goal', () => {
    expect(bar({ sandbox: true, level: 7 }).goal).toBeUndefined();
  });
});
