// What a machine says to a part before the player buys it. The words come from the rules of `install`, for a PC and for a server.
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type * as gameTypes from '@/worker/game/game';
import { Game } from '@/worker/game/game';
import { coresUsed, jobShares, scoreFor, workOf } from './facts';
import { carrierOf, fitLines, fits } from './fit';

function machine(o: { board?: string; psu?: string } = {}): gameTypes.Snapshot {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true });
  for (const id of ['case3', o.board ?? 'board3', o.psu ?? 'psu3', 'cpu2']) {
    const b = g.purchase(id);
    if (b.ok) {
      g.install(b.invId);
    }
  }
  return g.snapshot();
}
const line = (s: gameTypes.Snapshot, id: string, label: string) => fitLines(s, id).find((x) => x.label === label);

describe('what the machine says to a part', () => {
  it('the dual core overloads the regulator of the Mainstream board, and the four small cores do not', () => {
    const s = machine({ board: 'board2' });
    expect(line(s, 'cpu2d', 'Board regulator')).toMatchObject({ ok: false });
    expect(line(s, 'cpu3z', 'Board regulator')).toMatchObject({ ok: true });
    expect([fits(s, 'cpu2d'), fits(s, 'cpu3z')]).toStrictEqual([false, true]);
  });

  it('names what must be better first: the board, or the supply', () => {
    const s = machine({ board: 'board2', psu: 'psu2' });
    expect([carrierOf(s, 'cpu2d'), carrierOf(s, 'cpu3z')]).toStrictEqual(['board', null]);
    expect(carrierOf(machine({ psu: 'psu2' }), 'gpu3')).toBe('psu');
  });

  it('a card that the slot feeds needs no lead, and a large one needs those of the supply', () => {
    const s = machine({ psu: 'psu2' });
    expect(line(s, 'gpu2z', 'Power leads')).toStrictEqual({ ok: true, label: 'Power leads', text: 'needs none' });
    expect(line(s, 'gpu3', 'Power leads')?.ok).toBe(false);
  });

  it('a second card gets no jobs, but on a board where two share them', () => {
    const with2 = (board: string): gameTypes.Snapshot => {
      const s = machine({ board });
      const card = { ...must(s.devices[0], 'a part'), id: 'card', spec: 'gpu1', kind: 'gpu' as const, burnt: false };
      return { ...s, devices: [...s.devices, card] };
    };
    expect(line(with2('board3'), 'gpu2', 'Cards at work')).toMatchObject({ ok: false, text: '1 of 2 on this board' });
    expect(fits(with2('board3'), 'gpu2z')).toBe(true);
    expect(line(machine(), 'gpu2', 'Cards at work')).toBeUndefined();
    expect(line(with2('board7'), 'gpu2', 'Cards at work')).toBeUndefined();
  });

  it('a part with no place says so, and a part of a server has none in a PC', () => {
    expect(line(machine(), 'cpus1', 'Place')).toMatchObject({ ok: false });
    expect(line(machine(), 'cpu3', 'Place')).toBeUndefined();
  });

  it('says how many cores the system leaves asleep, and that the part works all the same', () => {
    const s: gameTypes.Snapshot = { ...machine(), os: null };
    expect(line(s, 'cpu3z', 'Cores at work')).toMatchObject({ ok: false, text: '1 of 4 with your OS' });
    expect(fits(s, 'cpu3z')).toBe(true);
    expect([1, 2, 3].map((tier) => coresUsed(4, tier))).toStrictEqual([1, 2, 4]);
  });
});

describe('what a part does for the jobs of the player', () => {
  it('the jobs of a level add up to the whole', () => {
    expect(jobShares(11).reduce((n, x) => n + x.pct, 0)).toBe(100);
  });

  it('one fast core is the quickest at one job, four small ones do more at once', () => {
    const work = { level: 13, osTier: 3 };
    const [flare, flock] = [scoreFor(work, 'cpu4h'), scoreFor(work, 'cpu3z')];
    expect(flare.one).toBeGreaterThan(1.5 * flock.one);
    expect(flock.all).toBeGreaterThan(flare.all);
    expect(workOf(machine(), false).osTier).toBeGreaterThanOrEqual(3);
  });
});
