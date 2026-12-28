import { describe, expect, it } from 'vitest';
import { machineWord } from '@/core/ui/logicMachine';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { MachineWarning } from '@/worker/game/typesFleet';
import { nameOf, stateOf, worstOf } from './tagWords';

const warned = (id: number, kind: MachineWarning['kind']) =>
  machineAccount({ id, name: `PC ${id}`, warnings: [{ kind, text: `it has ${kind}` }] });
const off = (id: number) => machineAccount({ id, name: `PC ${id}`, powered: false, phase: 'off' });
const well = (id: number) => machineAccount({ id, name: `PC ${id}` });

describe('what a tag says for several machines', () => {
  it('is their number, and the name of one alone', () => {
    expect(nameOf([off(2), off(3)])).toBe('2 PCs');
    expect(nameOf([off(2)])).toBe('PC 2');
  });

  it('is the state they share, else how many have the worst one', () => {
    const word = machineWord(off(2));
    expect(stateOf([off(2), off(3)])).toStrictEqual({ word: word.word, tone: word.tone });
    const mixed = stateOf([off(2), well(3), off(4)]);
    expect(mixed.word).toBe(`1 ${machineWord(well(3)).word.toLowerCase()}`);
    expect(mixed.tone).toBe(machineWord(well(3)).tone);
  });

  it('leads to the one with the worst trouble, else to one with a warning, else to the first', () => {
    expect(worstOf([well(2), warned(3, 'wear'), warned(4, 'fault')])).toStrictEqual({
      id: 4,
      why: 'PC 4: it has fault',
    });
    expect(worstOf([well(2), warned(3, 'hot')])).toStrictEqual({ id: 3, why: 'PC 3: it has hot' });
    expect(worstOf([well(2), well(3)])).toStrictEqual({ id: 2, why: null });
    expect(worstOf([])).toBeNull();
  });
});
