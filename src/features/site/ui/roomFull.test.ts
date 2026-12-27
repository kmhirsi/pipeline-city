// When the last card opens, and what it says.

import { describe, expect, it } from 'vitest';
import { behindMenu, snapshot } from '@/app/store';
import { snap } from '@/core/ui/testdata';
import { roomAccount } from '@/core/ui/testdata.fleet';
import type { SnapSite } from '@/worker/game/typesSite';
import { dismissRoomFull, isNews, roomFull } from './roomFullState';
import { builtWords } from './roomFullWords';

const siteFull = (at: number | null): SnapSite => {
  const room = roomAccount();
  return { ...room, power: { ...room.power, full: { meanW: 3010, goalW: 3000, at } } };
};

describe('the last card', () => {
  it('is news when the room has just filled, and not in a game that was full before', () => {
    expect(isNews({ baseTick: 5000, site: siteFull(null) })).toBe(false);
    expect(isNews({ baseTick: 5000, site: siteFull(4999) })).toBe(true);
    expect(isNews({ baseTick: 5000, site: siteFull(1000) })).toBe(false);
  });

  it('waits behind the main menu until the player comes into the game', () => {
    behindMenu.value = true;
    snapshot.value = { ...snap({ baseTick: 5000 }), site: siteFull(4999) };
    expect(roomFull.value).toBe(false);
    behindMenu.value = false;
    expect(roomFull.value).toBe(true);
    dismissRoomFull();
    snapshot.value = null;
  });

  it('counts what the player has built', () => {
    const machines = [
      { kind: 'pc', incomePerMinute: 1200 },
      { kind: 'server', incomePerMinute: 3000 },
      { kind: 'server', incomePerMinute: 2800 },
    ] as const;
    expect(builtWords({ completed: 4210, site: siteFull(9) }, machines).map((w) => w.text)).toStrictEqual([
      '3,000 W, day and night: the flat has no more',
      '1 PC and 2 servers at work',
      '4,210 jobs done since your first key',
      '$7,000 in the last minute',
      'The room holds no more. The work goes on.',
    ]);
  });
});
