// The limits of a rush on the usual PC of level 6, beside its other clients (docs/MID_GAME.md): it is just too slow, and the right module in the helper slot
// is fast enough. Heavy: it plays real jobs.

import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import * as kit from '../../../business/sim/testkit';
import { atLevel, RUSH_LIMITS } from './config';

const LEVEL = 6;
const MINUTES = 9;

function fit(g: Game, id: string): void {
  g.powerButton();
  const bought = g.purchase(id);
  expect(bought.ok && g.install(bought.invId).ok).toBe(true);
  g.powerButton();
}

/** The part of the jobs of a rush that are fast enough. */
function fast(kind: string, module: string | null): number {
  const g = kit.shop(LEVEL, { seed: 3 });
  if (module !== null) {
    fit(g, module);
  }
  kit.run(g, 5);
  g.acceptOrder(must(g.ordersSnap()?.offers[0], 'an offer').id);
  const o = must(g.orders.active, 'the order');
  Object.assign(o, { kind, limit: atLevel(RUSH_LIMITS, kind, LEVEL), count: 999, endsAt: Number.MAX_SAFE_INTEGER });
  kit.run(g, MINUTES);
  return o.done / Math.max(1, o.sent - o.keys.length);
}

describe('the limits of a rush', () => {
  it.each([
    ['loan', 'fpu1'],
    ['db', 'cache1'],
  ])(
    '%s needs the %s',
    (kind, module) => {
      expect(fast(kind, null)).toBeLessThan(0.2);
      expect(fast(kind, module)).toBeGreaterThan(0.7);
    },
    60_000,
  );
});
