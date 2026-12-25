// The hands that take a part's cables out and in together, in the game (`reel.ts`): the player's own hand first, and one more for each cable that
// moves at the same time. A Build my PC job has the same (`buildstage/stagebase.ts`, `handsFor`).
import type * as threeTypes from 'three';
import type { PlugHand } from '../plughand3d';

/** What the pool needs of a hand. */
type Hand = Pick<PlugHand, 'kind' | 'cancel' | 'frame' | 'pullOut' | 'stow' | 'feed'>;

export class HandPool {
  private readonly more: Hand[] = [];
  private readonly taken = new Set<Hand>();

  /** `first`: the hand the player uses too (its owner frames it); `make`: one more hand in the scene. */
  constructor(
    private readonly first: Hand,
    private readonly make: () => Hand,
  ) {}

  /** A free hand plays `step`; it is free again when the step is over. */
  async use(step: (hand: Hand) => Promise<unknown>): Promise<void> {
    const hand = this.free();
    this.taken.add(hand);
    try {
      await step(hand);
    } finally {
      this.taken.delete(hand);
    }
  }

  private free(): Hand {
    const idle = [this.first, ...this.more].find((h) => !this.taken.has(h) && h.kind === null);
    if (idle) {
      return idle;
    }
    const hand = this.make();
    this.more.push(hand);
    return hand;
  }

  /** The hands at work let go. */
  cancel(): void {
    for (const h of this.taken) {
      h.cancel();
    }
  }

  /** One frame of the hands beside the first one. */
  frame(dt: number, cam: threeTypes.PerspectiveCamera, rate: number): void {
    for (const h of this.more) {
      h.frame(dt, cam, rate);
    }
  }
}
