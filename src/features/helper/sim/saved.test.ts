// The module over a save and a load, and out of its slot: it is there and works again, and a program made for it still ends without it.
import { describe, expect, it } from 'vitest';
import { Game } from '@/worker/game/game';
import * as rig from './helper.rig';

/** What the module has done since the power came on: sums, or reads found. */
function work(g: Game): number {
  const h = g.snapshot().helper;
  if (h?.kind === 'fpu') {
    return h.ops.add + h.ops.sub + h.ops.mul + h.ops.div;
  }
  return h?.stats.hits ?? 0;
}

/** A save goes to the disk as text: the game that comes back, with its power on. */
function reload(g: Game): Game {
  const text = JSON.stringify(g.toSave());
  const again = Game.fromSave(JSON.parse(text));
  again.powerButton();
  return again;
}

/** The part in the helper slot. */
const fitted = (g: Game) => g.board.devices.filter((d) => d.slot === 'helper0');

describe.each([
  ['cache1', 'mem.chase', 4],
  ['fpu1', 'cli.loan', 1],
] as const)('the module %s', (helper, template, scale) => {
  it('is in its slot and works after a load', () => {
    const g = rig.machine(helper);
    rig.boot(g);
    rig.ticksOf(g, template, scale);
    expect(work(g)).toBeGreaterThan(0);

    const again = reload(g);
    expect(fitted(again).map((d) => d.spec)).toStrictEqual([helper]);
    rig.boot(again);
    rig.ticksOf(again, template, scale);
    expect(work(again)).toBeGreaterThan(0);
    expect(again.errors).toBe(0);
  });

  it('comes out with the machine off, and the same job ends without it', () => {
    const g = rig.machine(helper);
    g.powerButton();
    const out = fitted(g).map((d) => g.uninstall(d.id).ok);
    expect(out).toStrictEqual([true]);
    g.powerButton();
    rig.boot(g);
    rig.ticksOf(g, template, scale);
    expect(g.snapshot().helper).toBeUndefined();
    expect(g.errors).toBe(0);
  });
});
