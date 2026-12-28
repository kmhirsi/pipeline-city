// What the player is told of a second-hand part near its end: one alert on the machine, one message with a way to the shop.
import { assert, beforeEach, describe, expect, it } from 'vitest';
import { usedAlerts } from '@/features/board/sim/alerts/used';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';
import { usedHints } from './usedNews';

let g: Game;
/** The processor of the machine has this many of its 7,200 ticks left. */
function leave(left: number): void {
  const d = g.board.devices.find((x) => x.slot === 'cpu0');
  assert.exists(d);
  d.condition = (0.4 * left) / 7200;
}
/** Where the message leads with this much money. */
function wayWith(money: number): string | undefined {
  g.money = money;
  return usedHints(g.snapshot(), 0)[0]?.shop;
}
beforeEach(() => {
  g = rig('ssd1', { cpu: 'cpu3u' });
});

describe('a second-hand part near its end', () => {
  it('says nothing until the last 20 minutes', () => {
    leave(1201);
    expect(usedAlerts(g.snapshot())).toStrictEqual([]);
    expect(usedHints(g.snapshot(), 0)).toStrictEqual([]);
  });

  it('then says how long it still works, and which part to buy', () => {
    leave(1200);
    g.money = 6000;
    expect(usedAlerts(g.snapshot())).toMatchObject([
      { title: 'The used Tiny-5F2 wears out', text: 'It works for 20 more minutes, then at half speed.' },
    ]);
    expect(usedHints(g.snapshot(), 0)).toMatchObject([
      { text: 'The used Tiny-5F2 has 20 minutes left. Then it runs at half speed.', shop: 'cpu3u' },
    ]);
  });

  it('leads to the best part that he can buy now, or else to its kind: never to a locked one', () => {
    leave(1200);
    expect(wayWith(4000)).not.toBe('cpu3u');
    expect(wayWith(1)).toBe('cpu');
  });

  it('at its end only the alert stays', () => {
    leave(0);
    expect(usedAlerts(g.snapshot())).toMatchObject([{ text: 'It runs at half speed.' }]);
    expect(usedHints(g.snapshot(), 0)).toStrictEqual([]);
  });

  it('a new part has no condition', () => {
    const other = rig('ssd1', { cpu: 'cpu3' }).snapshot();
    expect(other.devices.filter((d) => d.used !== undefined)).toStrictEqual([]);
  });
});
