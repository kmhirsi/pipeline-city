import { assert, describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import { handleMessage, newHost } from '@/worker/host';
import type { ToSim } from '@/worker/protocol';

/** A PC that is on, with its first key not in. */
function pc(money: number, level = 6): Game {
  const g = new Game({ seed: 1, preassembled: true, startLevel: level });
  g.progress.poweredOn = true;
  g.money = money;
  assert(g.powered);
  return g;
}
const specAt = (g: Game, slot: string): string | undefined => g.board.devices.find((d) => d.slot === slot)?.spec;
const run = (g: Game, ticks: number): void => {
  for (let i = 0; i < ticks; i++) {
    g.advanceBaseTick();
  }
};
const spares = (g: Game): string[] => g.inventory.map((i) => i.spec);

describe('buy and fit in one press', () => {
  it('pays, puts the part in its place, and starts the PC again', () => {
    const g = pc(500);
    expect(g.buyFit({ id: 'cpu1', slotId: 'cpu0' })).toStrictEqual({ ok: true });
    run(g, 10);
    expect([specAt(g, 'cpu0'), g.powered]).toStrictEqual(['cpu1', true]);
    expect(g.money).toBeLessThan(500);
    expect(spares(g)).toContain('cpu0');
  });

  it('takes the one of Parts first: a second press costs nothing', () => {
    const g = pc(500);
    g.buyFit({ id: 'cpu1', slotId: 'cpu0' });
    run(g, 10);
    const { money } = g;
    expect(g.buyFit({ id: 'cpu0', slotId: 'cpu0' }).ok).toBe(true);
    run(g, 10);
    expect([specAt(g, 'cpu0'), g.money >= money]).toStrictEqual(['cpu0', true]);
  });

  it('refuses a part that is locked or too dear, and one that does not fit costs nothing', () => {
    const poor = pc(1),
      low = pc(9000, 1),
      wrong = pc(9000);
    expect(poor.buyFit({ id: 'cpu1', slotId: 'cpu0' }).ok).toBe(false);
    expect(low.buyFit({ id: 'cpu4', slotId: 'cpu0' }).ok).toBe(false);
    expect(wrong.buyFit({ id: 'cpu1', slotId: 'dimm0' }).ok).toBe(false);
    expect([poor.money, low.money, wrong.money]).toStrictEqual([1, 9000, 9000]);
    expect(specAt(wrong, 'cpu0')).toBe('cpu0');
  });

  it('takes a part out into Parts, and says so when there is none', () => {
    const g = pc(500);
    expect(g.takeOut('dimm0')).toStrictEqual({ ok: true });
    expect([specAt(g, 'dimm0'), spares(g).includes('ram0')]).toStrictEqual([undefined, true]);
    expect(g.takeOut('dimm0').ok).toBe(false);
  });

  it('comes from the page as a message', () => {
    const h = newHost();
    h.game = pc(500);
    const say = (m: ToSim): string[] => handleMessage(h, m).map((r) => r.type);
    expect(say({ type: 'buyFit', id: 'cpu1', slotId: 'cpu0', machine: 1 })).toStrictEqual(['snapshot']);
    expect(say({ type: 'takeOut', slotId: 'dimm3', machine: 1 })).toContain('error');
  });
});
