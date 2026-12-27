// A card that comes into a server later (docs/render/rack.md "The hands"): its model is built a little a picture, so no picture waits for it.
import { runFor } from './budget';
import type * as cardonriserTypes from './cardonriser';
import type * as cardspotTypes from './cardspot';
import type * as riserTypes from './riser';

/** How long a picture may spend on a card (ms). */
const BUILD_MS = 4;

export class CardWear {
  private cur: { i: number; run: ReturnType<riserTypes.Riser['wear']> } | null = null;

  /** Some more of the card for the slot `i` (null: none). Null: it is not done; else what stands there now. */
  go(
    riser: riserTypes.Riser,
    i: number,
    card: cardspotTypes.ServerCard | null,
  ): { value: cardonriserTypes.CardOnRiser | null } | null {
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
