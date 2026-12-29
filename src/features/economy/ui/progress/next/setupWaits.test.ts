// A drive or an OS that is not set up has a line of the adviser, and its button leads to the "Set up" sheet.
import { assert, describe, expect, it } from 'vitest';
import { rig } from '@/worker/game/testkit';
import type { Game } from '@/worker/game/game';
import type { Advice } from './advice';
import { adviceOf, askOf, hostOf } from './walk.testkit';
import { setupWaits } from './setupWaits';

/** A PC on Paged OS 2.0 with this in Parts. */
function withParts(...specs: string[]): Game {
  const g = rig('nvme2', { cpu: 'cpu2', ram: 'ram2' });
  assert(g.uninstallOs().ok);
  for (const spec of ['os2', ...specs]) {
    const r = g.purchase(spec);
    assert(r.ok);
    if (spec === 'os2') {
      assert(g.install(r.invId).ok);
    }
  }
  g.progress.poweredOn = true;
  assert(g.powerButton().ok);
  return g;
}

const waits = (g: Game): Advice[] => setupWaits(askOf(hostOf(g)));

describe('a thing that is not set up', () => {
  it('is named while it lies in Parts, with a button that opens the sheet on it', () => {
    const g = withParts('ssd1'),
      [x] = waits(g),
      item = g.inventory.find((i) => i.spec === 'ssd1');
    expect(x).toMatchObject({
      head: 'The SATA SSD 64K is not set up',
      fix: { label: 'Set up', act: { go: { to: 'setup', thing: { invId: item?.id }, machine: 1 } } },
    });
    expect(adviceOf(hostOf(g)).map((a) => a.id)).toContain('setup:ssd1');
  });

  it('is no news once it waits for the job at work', () => {
    const g = withParts('ssd1'),
      item = g.inventory.find((i) => i.spec === 'ssd1');
    assert.exists(item);
    g.pendingSwaps = [{ invId: item.id, slotId: 'sata0' }];
    expect(waits(g)).toHaveLength(0);
  });

  it('is not an older OS, nor one that earns less on a single core', () => {
    expect(waits(withParts('os1'))).toHaveLength(0);
    expect(waits(withParts('os3'))).toHaveLength(0);
  });
});
