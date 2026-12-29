import { describe, expect, it } from 'vitest';
import { machineWord } from '@/core/ui/logicMachine';
import { machineAccount } from '@/core/ui/testdata.fleet';
import type { MachineSummary } from '@/worker/protocol';
import { drainSay } from './drainModel';

const PC2 = machineAccount({ id: 2 });
const say = (over: Partial<MachineSummary>, others = [PC2]): string => {
  const m = machineAccount(over),
    { button, word, text } = drainSay(m, [m, ...others]);
  return `[${button}] ${word} ${text}`.trim();
};
const word = (over: Partial<MachineSummary>): string => machineWord(machineAccount(over)).word;

describe('a machine that takes no clients, in words', () => {
  it('says what it still ends, and when it is safe to switch it off', () => {
    expect(say({})).toBe('[Take no clients] Takes clients.');
    expect(say({ drain: { left: 1 } })).toBe(
      '[Take clients again] Finishing 1 job. The other machines take its clients.',
    );
    expect(say({ drain: { left: 0 } })).toContain('Empty: safe to switch off.');
    expect(say({ drain: { left: 2 }, powered: false })).toContain('Off with 2 jobs on its drive.');
  });

  it('says that new clients wait when no other machine takes them', () => {
    const wait = 'No other machine takes clients now: new clients wait until one does.';
    expect(say({ drain: { left: 0 } }, [])).toContain(wait);
    expect(say({ drain: { left: 0 } }, [{ ...PC2, drain: { left: 0 } }])).toContain(wait);
    expect(say({ drain: { left: 0 } }, [{ ...PC2, offline: 'off' }])).toContain(wait);
  });

  it('shows in the state of the machine while it is on the network', () => {
    expect(word({ drain: { left: 3 } })).toBe('Finishing 3 jobs');
    expect(word({ drain: { left: 0 }, phase: 'idle-os' })).toBe('Empty: safe to switch off');
    expect(word({ drain: { left: 0 }, phase: 'off', offline: 'off' })).toBe('Off');
  });
});
