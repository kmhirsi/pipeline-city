// The words and the troubles of the machines that are not in view: from their short account only.
import { describe, expect, it } from 'vitest';
import type { MachineSummary, MachineWarning } from '@/worker/game/typesFleet';
import { machineWord, newTroubles, troubleKeys } from './logicMachine';

const FAULT: MachineWarning = { kind: 'fault', text: 'out of memory' };
const HOT: MachineWarning = { kind: 'hot', text: 'Core X2 is slowed by heat' };
const LINK: MachineWarning = { kind: 'link', text: 'the cable is out' };

const machine = (over: Partial<MachineSummary> = {}): MachineSummary => ({
  id: 2,
  kind: 'pc',
  name: 'PC 2',
  powered: true,
  phase: 'running-os',
  programsPerMinute: 0,
  incomePerMinute: 0,
  load: 0,
  wallW: 0,
  clients: [],
  warnings: [],
  ...over,
});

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

describe('the troubles of the machines out of view', () => {
  it('names a new one once', () => {
    const stopped = machine({ phase: 'error', warnings: [FAULT] });
    expect(heard(machine(), stopped)).toStrictEqual(['PC 2: out of memory']);
    expect(heard(stopped, stopped)).toStrictEqual([]);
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
