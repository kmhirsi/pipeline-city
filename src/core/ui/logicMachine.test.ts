// The words and the troubles of the machines that are not in view: from their short account only.
import { describe, expect, it } from 'vitest';
import type { MachineSummary, MachineWarning } from '@/worker/game/typesFleet';
import { describeOther, machineWord, newTroubles, troubleKeys } from './logicMachine';
import { machineAccount } from './testdata.fleet';

const FAULT: MachineWarning = { kind: 'fault', text: 'out of memory' };
const HOT: MachineWarning = { kind: 'hot', text: 'Core X2 is slowed by heat' };
const LINK: MachineWarning = { kind: 'link', text: 'the cable is out' };

const machine = (over: Partial<MachineSummary> = {}): MachineSummary => machineAccount({ id: 2, ...over });

/** The troubles of PC 2 that are new after `before`, while PC 1 is in view. */
const heard = (before: MachineSummary, now: MachineSummary, inView = 1): string[] =>
  newTroubles(troubleKeys([before]), [now], inView).map((t) => `${t.name}: ${t.warning.text}`);

describe('the word of a machine out of view', () => {
  it('says what it does, and why it stopped', () => {
    expect(machineWord(machine())).toMatchObject({ word: 'Running', tone: 'ok' });
    expect(machineWord(machine({ phase: 'off' }))).toMatchObject({ word: 'Off', tone: 'idle' });
    expect(machineWord(machine({ phase: 'error', warnings: [HOT, FAULT] }))).toMatchObject({
      word: 'Out of memory',
      tone: 'bad',
    });
  });

  it('tells a machine without power from one that is off', () => {
    const cut = machine({ phase: 'off', warnings: [{ kind: 'power', text: 'the bill is not paid' }] });
    expect(machineWord(cut)).toMatchObject({ word: 'No power', tone: 'bad' });
  });
});

describe('the tooltip of a case out of view', () => {
  it('names the machine and what a click does, and nothing else in the room', () => {
    expect(describeOther('case@2', [machine()])).toStrictEqual({ title: 'PC 2', plain: 'Running: click to go to it' });
    expect(describeOther('case', [machine()])).toBeNull();
  });
});

describe('the troubles of the machines out of view', () => {
  it('names a new one once', () => {
    const stopped = machine({ phase: 'error', warnings: [FAULT] });
    expect(heard(machine(), stopped)).toStrictEqual(['PC 2: out of memory']);
    expect(heard(stopped, stopped)).toStrictEqual([]);
  });

  it('says once what stops many machines at the same time', () => {
    const cut = [2, 3, 4].map((id) => machine({ id, name: `PC ${id}`, warnings: [FAULT] }));
    expect(newTroubles(new Set(), cut, 1).map((t) => `${t.name}: ${t.warning.text}`)).toStrictEqual([
      'PC 2 and 2 more: out of memory',
    ]);
  });

  it('leaves the machine in view alone: it shows its own', () => {
    expect(heard(machine(), machine({ warnings: [FAULT] }), 2)).toStrictEqual([]);
  });

  it('is quiet about heat, and about the link of a machine that is not up', () => {
    const boots = machine({ phase: 'booting-os', warnings: [LINK, HOT] });
    expect(heard(machine(), boots)).toStrictEqual([]);
    expect(heard(boots, machine({ warnings: [LINK, HOT] }))).toStrictEqual(['PC 2: the cable is out']);
  });
});
