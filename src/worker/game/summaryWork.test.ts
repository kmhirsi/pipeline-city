// The jobs on a machine in the short account of it (summaryWork.ts).
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { Game } from './game';
import { netRig } from './testkit';
import type { WorkSnap } from './typesFleet';

const runningOn = (g: Game): WorkSnap | undefined => g.machineSummary().work.find((w) => w.at === 'run');

/** Runs until `done` holds, or for a long time. */
function until(g: Game, done: () => boolean): void {
  for (let i = 0; i < 1500 && !done(); i++) {
    g.advanceBaseTick();
  }
}

describe('the jobs in the short account of a machine', () => {
  it('a PC without an OS runs one key and keeps no line', () => {
    const g = new Game({ seed: 1, preassembled: true });
    expect(g.machineSummary()).toMatchObject({ work: [], freePlaces: 0, atOnce: 1 });
    until(g, () => g.trayKeyIds().length > 0);
    const id = must(g.trayKeyIds()[0], 'a key');
    expect(g.plugKey(id).ok).toBe(true);
    expect(g.machineSummary().work).toMatchObject([{ id, at: 'run' }]);
  });

  it('under an OS a job waits in line behind the one that runs, and takes a place there', () => {
    const g = netRig('ssd1', { keys: [] }),
      free = g.machineSummary().freePlaces;
    expect(free).toBeGreaterThan(0);
    g.enqueue({ template: 'cli.scan', scale: 4, net: true });
    until(g, () => runningOn(g)?.ran !== undefined);
    g.enqueue({ template: 'cli.log', scale: 1, net: true });
    until(g, () => g.machineSummary().work.length > 1);
    expect(runningOn(g)?.type).toBe('scan');
    expect(g.machineSummary().work).toContainEqual(expect.objectContaining({ type: 'log', at: 'line' }));
    expect(g.machineSummary().freePlaces).toBeLessThan(free);
  });
});
