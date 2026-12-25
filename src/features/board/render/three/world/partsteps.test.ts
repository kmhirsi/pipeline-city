// The steps of the game's parts (`partsteps.ts`): the cables that go with a part move with it, out before it and in after it.
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';
import { dev } from '@/core/ui/testdata';
import { cablesLost } from '@/features/board/sim/cables';
import { must } from '@/core/render/must';
import { PSU_BODY } from '../basement3d';
import { endMotion, startMotion, stepMotion } from '../partmotion';
import { boardOf } from './change';
import { cableSteps, chainPace, nextCable, partSteps } from './partsteps';

const psu = dev({ id: 'dev4', spec: 'psu0', kind: 'psu', slot: 'atx0' }),
  cpu = dev({ id: 'dev1', spec: 'cpu0', kind: 'cpu', slot: 'cpu0' }),
  board = boardOf([cpu, psu], { boardTier: 0, caseTier: 0 }),
  lost = cablesLost(board, psu.id);

const box = (): Mesh => new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial());

/** A machine's root with the supply's unit, the CPU and one object for each cable that goes with the supply. */
function machine() {
  const root = new Group(),
    unit = new Group(),
    body = box(),
    chip = box(),
    cables = lost.map((id) => {
      const o = box();
      o.userData['id'] = `cable.${id}`;
      return o;
    });
  body.name = PSU_BODY;
  unit.add(body);
  chip.userData['id'] = cpu.id;
  root.add(unit, chip, ...cables);
  return { root, unit, cables };
}

describe('the steps of the parts that move in the game', () => {
  it('finds the cables that exist only with the supply', () => {
    expect(lost.length).toBeGreaterThan(0);
    expect(cablesLost(board, cpu.id)).toStrictEqual([]);
  });

  it('lifts the cables of a part off before the part goes, with the motion the stage plays for a cable', () => {
    const m = machine(),
      { steps, objs } = partSteps(m.root, [psu], { dir: 'out', board });
    expect(steps).toHaveLength(lost.length + 1);
    expect(objs.slice(0, lost.length)).toStrictEqual(m.cables);
    const kinds = steps.map((s) => s().kind);
    expect(kinds.slice(0, lost.length).every((k) => k === 'cable')).toBe(true);
    expect(kinds.at(-1)).toBe('psu');
  });

  it('brings the cables in after the part, each shown at its turn', () => {
    const m = machine();
    for (const o of m.cables) {
      o.visible = false;
    }
    const { steps } = partSteps(m.root, [psu], { dir: 'in', board });
    expect(steps[0]?.().kind).toBe('psu');
    expect(m.cables[0]?.visible).toBe(false);
    expect(steps[1]?.().kind).toBe('cable');
    expect(m.cables[0]?.visible).toBe(true);
  });

  it('gives the cables the hand has a rig for to the hand: the step lasts until the hand is done', async () => {
    const m = machine(),
      [first = ''] = lost,
      calls: string[] = [],
      gate: (() => void)[] = [],
      waited = new Promise<void>((resolve) => {
        gate.push(resolve);
      });
    const hand = {
      has: (id: string) => id === first,
      plugged: () => true,
      pull: async (id: string) => {
        calls.push(`pull ${id}`);
        await waited;
      },
      out: async (id: string, pace: number) => {
        calls.push(`out ${id} ${pace}`);
        await waited;
      },
      in: async (id: string, pace: number) => {
        calls.push(`in ${id} ${pace}`);
        await waited;
      },
      stop: () => calls.push('stop'),
      hold: (ids: string[]) => calls.push(`hold ${ids.join(',')}`),
      free: (ids: string[]) => calls.push(`free ${ids.join(',')}`),
    };
    const out = cableSteps(m.root, [psu], { dir: 'out', board, hand });
    expect(out.objs).toStrictEqual(m.cables.slice(1));
    // (a way in holds the hand's cables out of sight until their turn; a step cut short lets go, and the cable shows)
    const [back] = cableSteps(m.root, [psu], { dir: 'in', board, hand }).steps;
    endMotion(must(back, 'the step in')());
    expect(calls).toStrictEqual([`hold ${first}`, `in ${first} 1`, 'stop', `free ${first}`]);
    calls.length = 0;
    const anim = must(out.steps[0], 'the step out')();
    expect(calls).toStrictEqual([`out ${first} 1`]);
    expect(stepMotion(anim, 60).ended).toBe(false);
    gate[0]?.();
    await waited;
    await Promise.resolve();
    await Promise.resolve();
    expect(stepMotion(anim, 0.01).ended).toBe(true);
  });

  it('takes each cable back whole, the next one soon after it, then the cover goes and the part', () => {
    const m = machine(),
      cover = box(),
      calls: string[] = [];
    const note =
      (what: string) =>
      async (id: string, speed?: number): Promise<void> => {
        calls.push([what, id, speed].join(' ').trim());
        await Promise.resolve();
      };
    const hand = {
      has: () => true,
      plugged: () => true,
      pull: note('pull'),
      out: note('out'),
      in: note('in'),
      stop: vi.fn<() => void>(),
      hold: vi.fn<() => void>(),
      free: vi.fn<() => void>(),
    };
    const step = () => {
      calls.push('cover');
      return startMotion(m.root, [cover], { kind: 'shroud', dir: 'out' });
    };
    const how = { board, hand, cover: { o: cover, step } };
    // (the mains cord is behind the case: its plug comes out beside the cover, and the cord goes beside the supply)
    expect(lost.at(-1)).toBe('pcmains');
    const inside = lost.slice(0, -1),
      pace = chainPace(inside.length),
      { steps } = partSteps(m.root, [psu], { dir: 'out', ...how }),
      kinds = steps.map((s) => s().kind);
    expect(inside.length).toBeGreaterThan(1);
    expect(calls).toStrictEqual([...inside.map((id) => `out ${id} ${pace}`), 'cover', 'pull pcmains', 'out pcmains 1']);
    // (the first cable starts at once; the cover starts a while after the last one, and the supply after the cover)
    const after = steps.map((s) => s.after),
      next = nextCable(inside.length);
    expect(after.slice(0, inside.length)).toStrictEqual([undefined, ...inside.slice(1).map(() => next)]);
    const [cover0 = 0, , part0 = 0] = after.slice(inside.length);
    expect(cover0).toBeGreaterThan(next);
    expect(part0).toBeGreaterThan(0.2);
    expect(kinds.slice(-4)).toStrictEqual(['shroud', 'cable', 'psu', 'cable']);
    expect(steps.slice(-4).map((s) => s.beside === true)).toStrictEqual([false, true, false, true]);
    // (on the way in the cover goes on before the cables run out)
    calls.length = 0;
    const back = partSteps(m.root, [psu], { dir: 'in', ...how }).steps.map((s) => s());
    expect(calls).toStrictEqual(['cover', ...inside.map((id) => `in ${id} ${pace}`), 'in pcmains 1.6']);
    expect(back[0]?.kind).toBe('psu');
  });

  it('moves a long chain of cables quicker and closer together, so it takes no longer than a short one', () => {
    expect([1, 2, 4, 14].map((n) => chainPace(n))).toStrictEqual([1, 1.6, 1.6, 2.4]);
    expect(nextCable(2)).toBeCloseTo(0.18);
    expect(nextCable(14) * 13).toBeCloseTo(0.45);
  });

  it('gives no step for a cable that is not built, or that left already', () => {
    const m = machine();
    for (const o of m.cables) {
      o.visible = false;
    }
    expect(cableSteps(m.root, [psu], { dir: 'out', board }).steps).toHaveLength(0);
    expect(cableSteps(new Group(), [psu], { dir: 'in', board }).steps).toHaveLength(0);
    expect(partSteps(m.root, [cpu], { dir: 'out', board }).steps).toHaveLength(1);
  });
});
