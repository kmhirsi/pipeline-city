import { afterEach, describe, expect, it } from 'vitest';
import { fitting } from '@/app/interaction';
import { machinesView } from '@/app/machinesView';
import { snap } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { pcStatus } from './pcStatus';

const PC = { id: 1, name: 'PC 1' };
const ALONE = machinesView.peek();

describe("the PC's tag", () => {
  afterEach(() => {
    fitting.value = false;
    machinesView.value = ALONE;
  });

  it('says that a new board or case is on its way in, and no ring counts', () => {
    fitting.value = true;
    expect(pcStatus(snap(), PC, [])).toMatchObject({ name: 'PC 1', word: 'Fitting…', tone: 'busy', ring: null });
  });

  it('says that a new machine gets no clients, and not that it waits for a job', () => {
    const idle = snap({ phase: 'idle-os', powered: true, plugged: null }),
      first = machineAccount({ id: 1 }),
      others = [machineAccount({ id: 2, clients: ['web'] })];
    machinesView.value = { inView: 1, machines: [first, ...others] };
    expect(pcStatus(idle, PC, [])).toMatchObject({ word: 'No clients yet', tone: 'warn' });
    machinesView.value = { inView: 1, machines: [{ ...first, clients: ['data'] }, ...others] };
    expect(pcStatus(idle, PC, []).word).toBe('Waiting for a key');
  });

  it('gives the state of the PC when nothing is on its way', () => {
    expect(pcStatus(snap(), PC, []).word).not.toBe('Fitting…');
  });
});
