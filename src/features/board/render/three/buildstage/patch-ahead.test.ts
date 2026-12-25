import { describe, expect, it } from 'vitest';
import { snap } from '@/core/ui/testdata';
import { PatchAhead } from './patch-ahead';

type Args = Parameters<PatchAhead['start']>;

/** The slices of a patch. */
function* slices(): Generator<void> {
  yield;
  yield;
}

/** A machine; `asked`: the snapshots whose patches it was asked for. */
function rig() {
  const asked: unknown[] = [];
  const m = {
    prepared: [],
    prepare: (s: unknown) => {
      asked.push(s);
      return slices();
    },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- what the stage's machine is asked for, and no more
  return { asked, m: m as unknown as Args[1], draw: {} as Args[0] };
}

describe('a patch made ahead', () => {
  it('is made once for a snapshot, and who waits hears that it stands', async () => {
    const { asked, m, draw } = rig(),
      s = snap(),
      ahead = new PatchAhead();
    ahead.start(draw, m, s);
    ahead.start(draw, m, s);
    expect(asked).toStrictEqual([s]);
    const made = ahead.made();
    ahead.step(false);
    await made;
    ahead.start(draw, m, s);
    expect(asked).toHaveLength(1);
  });

  it('goes with the machine it was made for, and nobody waits for it any more', async () => {
    const { asked, m, draw } = rig(),
      s = snap(),
      ahead = new PatchAhead();
    ahead.start(draw, m, s);
    const made = ahead.made();
    ahead.drop();
    await made;
    ahead.start(draw, m, s);
    expect(asked).toHaveLength(2);
  });
});
