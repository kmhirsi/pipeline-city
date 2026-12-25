// What the constructor makes (`buildstage.ts`) and calls of the later layers, declared for the layers between.
import type { OrbitView } from '@/core/render/three/camera';
import type { Post } from '@/core/render/three/post';
import type { ProgramRanks } from '@/core/render/three/drawsort';
import { PlugHand } from '../plughand3d';
import type * as plughandTypes from '../plughandtypes';
import type { BoardLive3D } from '../boardlive3d';
import type { Lens3D } from '../lens3d';
import type { RenderContext } from '@/core/render/three/init';
import { StageState } from './stagestate';

export abstract class StageBase extends StageState {
  /** What the constructor makes (`BuildStage`): the renderer, its passes and the layers drawn over the machine. */
  protected abstract readonly host: HTMLElement;
  protected abstract readonly ctx: RenderContext;
  protected abstract readonly post: Post;
  /** The materials' program ranks, for the opaque draws' order (`stillFrames`, as the game's world). */
  protected abstract readonly ranks: ProgramRanks;
  protected abstract readonly lens: Lens3D;
  protected abstract readonly live: BoardLive3D;
  protected abstract readonly hand: PlugHand;
  protected abstract view: OrbitView;
  protected abstract goal: OrbitView;
  protected abstract W: number;
  protected abstract H: number;
  /** What the constructor calls of the later layers. */
  protected abstract frameView(): OrbitView;
  protected abstract handHost(): plughandTypes.HandHost;
  protected abstract listen(el: HTMLCanvasElement): void;
  protected abstract warmModels(): void;
  protected abstract watchGraphics(): void;
  protected abstract watchHost(host: HTMLElement): void;

  /** The hands that move the front-panel leads beside `hand`, so that the leads play together (`panel.ts`): made as they are needed. */
  protected readonly leadHands: PlugHand[] = [];

  /** A hand for each of `n` cables that play together: the stage's own first. */
  protected handsFor(n: number): PlugHand[] {
    while (this.leadHands.length < n - 1) {
      this.leadHands.push(this.newHand());
    }
    return [this.hand, ...this.leadHands].slice(0, n);
  }

  /** One more hand on the stage. */
  protected newHand(): PlugHand {
    const hand = new PlugHand(this.handHost(), this.ctx.renderer.domElement);
    this.ctx.scene.add(hand.root);
    return hand;
  }

  /** Every hand lets go. */
  protected cancelHands(): void {
    for (const h of [this.hand, ...this.leadHands]) {
      h.cancel();
    }
  }

  /** Is a hand holding a plug (`PlugHand.kind`, the cable's id)? */
  protected get holding(): boolean {
    return [this.hand, ...this.leadHands].some((h) => h.kind !== null && h.kind !== '');
  }
}
