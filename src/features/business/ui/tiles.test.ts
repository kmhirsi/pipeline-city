import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import { Game } from '@/worker/game/game';
import { MINUTE, UNLOCK } from '../sim/config';
import type * as tileTypes from './tiles';
import { homeTiles } from './tiles';

/** The laptop's home screen after some minutes at a level, with the campaigns the player runs. */
function home(level: number, minutes: number, types: string[] = []): tileTypes.HomeTile[] {
  const g = new Game({ seed: 4, preassembled: true, startLevel: level, economy: { startMoney: 5000 } });
  g.advanceBaseTick();
  for (const type of types) {
    g.promote({ type, budget: 1, length: 1 });
  }
  for (let i = 0; i < minutes * MINUTE; i++) {
    g.advanceBaseTick();
  }
  return homeTiles(g.snapshot().business);
}
const figures = (tiles: tileTypes.HomeTile[]): string[] => tiles.map((t) => t.figure);

describe('homeTiles', () => {
  it('says when a screen opens, and tells nothing before', () => {
    expect(figures(homeTiles(null))).toStrictEqual(['Level 5', 'Level 5', 'Level 4', `Level ${UNLOCK.servers}`]);
    expect(home(4, 0).map((t) => t.open)).toStrictEqual([false, false, true, false]);
  });

  it('tells the campaigns, the share and the profit', () => {
    const [marketing, market, accounts] = home(5, 2);
    expect(marketing).toMatchObject({ figure: 'None', open: true });
    expect(market?.figure).toMatch(/^\d+%$/u);
    expect(accounts?.figure).toMatch(/ a min$/u);
  });

  it('counts the servers that run', () => {
    const told = [
      { all: 0, on: 0 },
      { all: 1, on: 1 },
      { all: 4, on: 3 },
    ].map((f) => homeTiles(null, f)[3]);
    expect(told.map((t) => `${t?.figure} ${t?.line}`)).toStrictEqual([
      'None no server yet',
      '1 on of 1 server',
      '3 on of 4 servers',
    ]);
  });

  it('adds up the campaigns that run', () => {
    const two = must(home(5, 0, ['everyday', 'data'])[0], 'marketing');
    expect(two.figure).toMatch(/^\$[\d.]+ a min$/u);
    expect(two.line).toBe('for 2 campaigns');
    expect(home(5, 0, ['everyday'])[0]?.line).toBe('for 1 campaign');
  });
});
