// The sun's shadow map drawn over a few frames (`citystill.ts`): every caster of the city is in it, too much for one frame of a weak GPU, which
// then hitched at each step of the sun. The shares go to a second map, and the city keeps the last whole one, with its own matrix, until then.
import { Matrix4 } from 'three';
import type * as threeTypes from 'three';
import { Slices } from './slices';

/** The map is drawn in this many shares, one a frame. */
export const SUN_SHARES = 8;

type Shadow = Pick<threeTypes.DirectionalLight['shadow'], 'map' | 'matrix'>;

export class SunShares {
  private readonly slices = new Slices();
  /** The map that is not shown: the next one is drawn into it. */
  private back: Shadow['map'] = null;
  /** The matrix of the map that is shown. */
  private readonly matrix = new Matrix4();
  /** A map is under way. */
  busy = false;

  /** A new map for `shadow` of what `scene` shows once it is `cut` to what the sun sees (which may move the shadow's camera). */
  begin(scene: threeTypes.Object3D, shadow: Shadow, cut: () => void): void {
    this.matrix.copy(shadow.matrix);
    cut();
    shadow.matrix.copy(this.matrix);
    this.slices.beginMap(scene, SUN_SHARES);
    this.busy = true;
  }

  /** The map under way is given up. */
  drop(): void {
    this.busy = false;
  }

  /** Draws the next share by `draw`, a render that draws the sun's map. After the last one the city has the new map. */
  step(renderer: Pick<threeTypes.WebGLRenderer, 'clear'>, shadow: Shadow, draw: () => void): void {
    const { last, first } = this.slices,
      { map } = shadow,
      { clear } = renderer;
    shadow.map = this.back;
    if (!first) {
      // (three empties the map before each draw of it: the shares before this one are in there)
      renderer.clear = (): void => undefined;
    }
    this.slices.only(draw);
    renderer.clear = clear;
    if (last) {
      this.back = map;
      this.busy = false;
      return;
    }
    this.back = shadow.map;
    shadow.map = map;
    shadow.matrix.copy(this.matrix);
  }

  dispose(): void {
    this.back?.dispose();
    this.back = null;
  }
}
