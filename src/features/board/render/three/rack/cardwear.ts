// A card that comes into a server later (docs/render/rack.md "The hands"): its model is built a little a picture, so no picture waits for it.
import { BUILD_MS, runFor } from './budget';
import type * as cardonriserTypes from './cardonriser';
import type * as cardspotTypes from './cardspot';
import type * as riserTypes from './riser';

export class CardWear {
  private cur: { i: number; run: ReturnType<riserTypes.Riser['wear']> } | null = null;

  /** Some more of the card for the slot `i` (null: none), or nothing to do with no riser there. Null: it is not done; else what stands there now. */
  go(
    riser: riserTypes.Riser | undefined,
    i: number,
    card: cardspotTypes.ServerCard | null,
  ): { value: cardonriserTypes.CardOnRiser | null } | null {
    if (!riser) {
      return { value: null };
    }
    if (this.cur?.i !== i) {
      this.cur = { i, run: riser.wear(i, card) };
    }
    const done = runFor(this.cur.run, BUILD_MS);
    if (done) {
      this.cur = null;
    }
    return done;
  }
}
