// A cable the player drags by its plug: the game's hand (`plughand3d.ts`) and the game's gesture (`drag/gesture.ts`), with the stage's own words.
import { signal } from '@preact/signals';
import { follow } from '../drag/gesture';
import type * as dragTypes from '../drag/types';
import { StagePointer } from './pointer';

export abstract class StageCableHand extends StagePointer {
  // ------------------------------------------------------------------ the player's hand on a cable
  /** What the held plug would do at the pointer ("Plug into the CPU power socket", "Let go to plug into …") and where the pointer is: the toolbar draws it by the pointer. */
  readonly cableTip = signal<{ text: string; ok: boolean; x: number; y: number } | null>(null);

  /**
   * The player takes hold of a cable's plug (`down` found it, and the pointer moved): a seated plug is pulled out against its latch, a loose one lifted. The hand
   * holds it until the pointer is let go: over its socket it slides in and clicks (the game's rule: a cable other than the hot-pluggable ones needs the machine
   * off), anywhere else it falls on its cable and stays where it lands. Escape lets go and drops it.
   */
  protected beginCable(kind: string, e: PointerEvent): void {
    if (this.dead || this.status.peek().busy || this.cableDrop) {
      return;
    }
    const refusal = this.hand.refusal(kind);
    if (refusal !== null) {
      this.refuse(refusal);
      return;
    }
    this.clearRefusal();
    if (!this.hand.grab(kind, e.clientX, e.clientY)) {
      this.refuse('This lead cannot be moved.');
      return;
    }
    this.hover.value = null;
    const { style } = this.ctx.renderer.domElement;
    this.cableDrop = follow(
      { id: e.pointerId, cx: e.clientX, cy: e.clientY, target: null },
      {
        start: () => {
          style.cursor = 'grabbing';
        },
        move: (at) => {
          this.moveCable(at);
        },
        finish: (at) => {
          style.cursor = '';
          this.dropCable(at);
        },
      },
    );
  }

  /** The held plug goes to a client point; what it would do there is shown there (`cableTip`). */
  protected moveCable({ cx, cy }: dragTypes.Point): void {
    this.hand.move(cx, cy, this.rawIdAt(cx, cy));
    const l = this.hand.label();
    this.cableTip.value = l ? { ...l, x: cx, y: cy } : null;
    this.demand.ask();
  }

  protected dropCable({ cx, cy, cancelled }: dragTypes.Release): void {
    this.cableDrop = null;
    this.cableTip.value = null;
    if (!this.dead) {
      this.hand.release(cx, cy, cancelled);
    }
    this.demand.ask();
  }
}
