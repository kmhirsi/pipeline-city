// The part that the shop opens at when the game says "Get a faster CPU".
import { describe, expect, it } from 'vitest';
import { must } from '@/core/sim/must';
import type * as gameTypes from '@/worker/game/game';
import { Game } from '@/worker/game/game';
import { ladderFor } from '../picker';
import { scoreFor, workOf } from './facts';
import { fits } from './fit';
import { upHere } from './nextPart';

function mainstream(): gameTypes.Snapshot {
  const g = new Game({ seed: 1, sandbox: true, preassembled: true });
  for (const id of ['case2', 'board2', 'psu2', 'cpu2']) {
    const b = g.purchase(id);
    if (b.ok) {
      g.install(b.invId);
    }
  }
  return g.snapshot();
}

describe('the better part for this machine', () => {
  it('is a processor that the board can carry and that does more work', () => {
    const s = mainstream(),
      part = must(upHere(s, ladderFor(s, 'cpu')), 'a better processor'),
      all = (id: string): number => scoreFor(workOf(s, true), id).all;
    expect(fits(s, 'cpu2d')).toBe(false);
    expect(fits(s, part.specId)).toBe(true);
    expect(all(part.specId)).toBeGreaterThan(all('cpu2'));
  });

  it('is the next one of the ladder when the machine carries none', () => {
    const s = mainstream(),
      dual = ladderFor(s, 'cpu').filter((x) => ['cpu2', 'cpu2d'].includes(x.specId));
    expect(upHere(s, dual)?.specId).toBe('cpu2d');
  });
});
