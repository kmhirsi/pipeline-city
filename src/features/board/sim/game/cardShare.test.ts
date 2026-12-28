// On a HIROBA board two cards of one kind share the jobs by their pace, and a job keeps its card (cardShare.ts).
import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/features/economy/sim/economy';
import type { Game } from '@/worker/game/game';
import { machine } from '@/worker/game/kernel.testkit';

ECONOMY.levelGating = false;
ECONOMY.caseGating = false;

const SEEDS = Array.from({ length: 2000 }, (_, i) => i * 7919 + 13);
/** How many of the jobs each card gets, by its lanes. */
function jobsByLanes(g: Game): Record<number, number> {
  const out: Record<number, number> = {};
  for (const seed of SEEDS) {
    const lanes = g.gpuTarget(seed)?.lanes ?? 0;
    out[lanes] = (out[lanes] ?? 0) + 1;
  }
  return out;
}

/** A machine with cards of 8 and 16 lanes, each with its power lead, on a board of this tier. */
function twoCards(tier = 6): Game {
  const g = machine('os2', 'cpu2', ['psu3', 'gpu1', 'gpu2']);
  g.board.tier = tier;
  for (const cable of g.missingCables()) {
    g.connectCable(cable);
  }
  return g;
}

/** Burns the parts of this spec. */
function burn(g: Game, spec: string): void {
  g.board.devices = g.board.devices.map((d) => (d.spec === spec ? { ...d, burnt: true } : d));
}

describe('two cards of one kind', () => {
  it('one card gets every job, as before', () => {
    expect(jobsByLanes(machine('os2', 'cpu2', ['gpu1']))).toStrictEqual({ 8: SEEDS.length });
  });

  it('on a standard board the first card gets every job, as before', () => {
    expect(jobsByLanes(twoCards(3))).toStrictEqual({ 8: SEEDS.length });
  });

  it('two different cards share them by their pace', () => {
    const g = twoCards(),
      got = jobsByLanes(g);
    expect(Object.keys(got)).toStrictEqual(['8', '16']);
    expect(got[16]).toBeGreaterThan(Number(got[8]) * 1.5);
  });

  it('a job keeps its card, and a burnt card gets none', () => {
    const g = twoCards(),
      first = SEEDS.map((seed) => g.gpuTarget(seed)?.base);
    expect(SEEDS.map((seed) => g.gpuTarget(seed)?.base)).toStrictEqual(first);
    burn(g, 'gpu2');
    expect(jobsByLanes(g)).toStrictEqual({ 8: SEEDS.length });
  });
});
