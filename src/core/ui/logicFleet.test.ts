import { describe, expect, it } from 'vitest';
import type { MachineSummary, MachineWarning } from '../../worker/game/typesFleet';
import { targetOf } from './logicFleet';
import { machineAccount } from './testdata.fleet';

const warned = (id: number, kind: MachineWarning['kind'], more: Partial<MachineSummary> = {}): MachineSummary =>
  machineAccount({ id, warnings: [{ kind, text: kind }], ...more });

const busy = (id: number, programsPerMinute: number): MachineSummary =>
  machineAccount({ id, programsPerMinute, clients: ['web'] });

describe('the machine to go to', () => {
  it('is the one with the worst trouble, and then the next one in trouble, round and round', () => {
    const fleet = [warned(1, 'wear'), machineAccount({ id: 2 }), warned(3, 'link'), warned(4, 'fault')];
    expect(targetOf(fleet, 2)).toMatchObject({ id: 4, kind: 'trouble', why: 'fault', count: 3 });
    expect(targetOf(fleet, 4)?.id).toBe(3);
    expect(targetOf(fleet, 3)?.id).toBe(1);
    expect(targetOf(fleet, 1)?.id).toBe(4);
  });

  it('is the slowest one that gets clients while nothing is wrong', () => {
    const fleet = [busy(1, 9), busy(2, 3), machineAccount({ id: 3 })];
    expect(targetOf(fleet, 1)).toMatchObject({ id: 2, kind: 'slow', count: 0 });
    expect(targetOf(fleet.slice(0, 1), 1)).toBeNull();
  });

  it('takes no notice of heat and waits, which come and go', () => {
    expect(targetOf([warned(1, 'hot'), warned(2, 'wait')], 1)).toBeNull();
  });

  it('counts a machine that is off and gets clients, unless the player has turned all of them off', () => {
    const off = { ...busy(1, 0), powered: false, phase: 'off' as const };
    expect(targetOf([off, busy(2, 4)], 2)).toMatchObject({ id: 1, kind: 'trouble' });
    expect(targetOf([off, { ...off, id: 2 }], 2)).toBeNull();
  });
});
