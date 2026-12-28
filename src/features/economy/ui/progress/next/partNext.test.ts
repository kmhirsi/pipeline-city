// Which part NEXT names while the best one must wait, on real machines of the game with the prices of the shop.
import { describe, expect, it } from 'vitest';
import { key } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { getSpec } from '@/features/board/sim/specs';
import { job } from '@/features/economy/ui/progress/deals.testdata';
import { nextStep } from './nextStep';
import { Game } from '@/worker/game/game';
import type { Snapshot } from '@/worker/protocol';

/** The first PC of a campaign with these parts, at a level, with money. A job waits, and running takes the longest. */
function pc(level: number, money: number, parts: string): Snapshot {
  const g = new Game({ seed: 1, preassembled: true, startLevel: level, economy: { startMoney: 1e6 } });
  g.powerButton();
  for (const id of parts.split(' ')) {
    const kind = getSpec(id)?.kind;
    for (const d of g.board.devices.filter((x) => getSpec(x.spec)?.kind === kind)) {
      g.uninstall(d.id, true);
    }
    const b = g.purchase(id);
    if (!b.ok || !g.install(b.invId).ok) {
      throw new Error(`${id} does not go in`);
    }
  }
  const s = g.snapshot(),
    purchases = s.purchases.map((p) => ({ ...p, affordable: p.price <= money })),
    net: Snapshot['net'] = { ...s.net, state: 'link-up', reason: null, offers: [key({ stage: 'offer' })] };
  return { ...s, jobLog: [job({ start: 1, ran: 2 })], inventory: [], money, purchases, net };
}
/** What the line says on such a PC. */
const says = (level: number, money: number, parts: string): string | undefined =>
  nextStep({ s: pc(level, money, parts), machines: [machineAccount()], alerts: [], shelf: undefined })?.need;

const FIRST = 'case1 board1 psu1 cooler1 cpu2 ram1 ssd1 os1';

describe('the part that NEXT names while the best one must wait', () => {
  it('is on sale now when one earns clearly more: memory, then a drive', () => {
    expect(says(3, 200, 'cpu1')).toBe('Add faster memory');
    expect(says(4, 200, 'cpu1 ram1 hdd0 os1')).toBe('Get a faster drive');
  });

  it('is cheaper than the one that the player saves for', () => {
    expect(says(5, 150, 'case1 board1 psu1 cpu1 ram1 ssd1 os1')).toBe('Add a cache module');
  });

  it('is the locked one only when nothing in the shop helps', () => {
    expect(says(3, 200, 'cpu1 ram1')).toBe('A faster CPU comes at level 5');
  });

  it('is the board first, when the CPU overloads the one in the PC', () => {
    expect(says(6, 900, FIRST)).toBe('Get a better board');
  });

  it('is OS 2 before the dual core: OS 1 leaves the second core asleep', () => {
    expect(says(9, 900, 'case2 board2 psu1 cooler1 cpu3u ram2 nvme2 os1 cache1')).toBe('Get a better OS');
  });
});
