// Which part NEXT names while the best one must wait, on real machines of the game with the prices of the shop.
import { describe, expect, it } from 'vitest';
import { key } from '@/core/ui/testdata';
import { machineAccount } from '@/core/ui/testdata.fleet';
import { getSpec } from '@/features/board/sim/specs';
import { job } from '@/features/economy/ui/progress/deals.testdata';
import type { Advice } from './advice';
import { adviceFor } from './adviser';
import { partOf } from './walk.testkit';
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
/** The part that a button leads to the "Set up" sheet with. */
const setUpOf = ({ fix }: Advice): string | undefined =>
  fix && 'go' in fix.act && fix.act.go.to === 'setup' ? fix.act.go.id : undefined;

/** What the adviser says on such a PC: the part that its button buys, or nothing. */
const says = (level: number, money: number, parts: string): string =>
  adviceFor({ s: pc(level, money, parts), machines: [machineAccount()], view: 1, alerts: [] })
    .slice(0, 1)
    .map((x) => partOf(x)?.id ?? setUpOf(x) ?? x.id)
    .join('');

describe('the part that the adviser names while the best one must wait', () => {
  it('is on sale now when one earns clearly more: memory', () => {
    expect(says(3, 200, 'cpu1')).toBe('ram1');
  });

  it('is no second drive beside OS 1: it would stay empty', () => {
    expect(says(4, 200, 'cpu1 ram1 hdd0 os1')).toBe('');
  });

  it('is cheaper than the one that the player cannot pay', () => {
    expect(says(5, 150, 'case1 board1 psu1 cpu1 ram1 ssd1 os1')).toMatch(/^cache/u);
  });

  it('is nothing when the shop has nothing for him: no word of a later level', () => {
    expect(says(3, 200, 'cpu1 ram1')).toBe('');
  });

  it('is the case first, when the next CPU needs a board that needs it, and the money is there for all three', () => {
    const first = 'case1 board1 psu1 cooler1 cpu2 ram1 ssd1 os1 cache1';
    expect(says(8, 3000, first)).toBe('case2');
    expect(says(8, 420, first)).not.toMatch(/^board|^case/u);
  });

  it('is OS 2 before the dual core: OS 1 leaves the second core asleep', () => {
    expect(says(9, 900, 'case2 board2 psu1 cooler1 cpu3u ram2 nvme2 os1 cache1')).toBe('os2');
  });
});
