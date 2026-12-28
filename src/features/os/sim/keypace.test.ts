// The first big purchase must not feel like a step back: with OS 1 a client's key is in and out at least as fast as without an OS (docs/OS.md "The pace of a key").
import { describe, expect, it } from 'vitest';
import type { Game } from '@/worker/game/game';
import { rig } from '@/worker/game/testkit';

const KEYS = 6;
const LONG = 200;

/** Ticks until `ok`, or a failure after `LONG`. */
function until(g: Game, ok: () => boolean): number {
  const from = g.baseTick;
  while (!ok()) {
    if (g.baseTick - from > LONG) {
      throw new Error(`still ${g.currentPhase()} after ${LONG} ticks`);
    }
    g.advanceBaseTick();
  }
  return g.baseTick - from;
}

/** Mean ticks from the plug to the pay, with the parts of a player who buys OS 1: one key after the other, no time lost between them. */
function keyTicks(os: boolean): number {
  const g = rig('hdd0', { os, startLevel: 3, keys: Array.from({ length: KEYS }, () => ({ template: 'cli' })) });
  let sum = 0;
  if (os) {
    g.powerButton();
    until(g, () => g.currentPhase() === 'idle-os');
  }
  for (const id of g.trayKeyIds()) {
    expect(g.plugAndBoot(id)).toMatchObject({ ok: true });
    sum += until(g, () => g.pluggedKey() === null && (os || !g.powered));
  }
  expect(g.completed).toBe(KEYS);
  return sum / KEYS;
}

describe('the pace of a key', () => {
  it('is faster with OS 1 than without an OS', () => {
    expect(keyTicks(true)).toBeLessThan(keyTicks(false) * 0.8);
  });
});
