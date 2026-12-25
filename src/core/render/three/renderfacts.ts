// One `renderer.render` (`fastdraw.ts`): what three worked out for it, which its first draws of each kind show.
import type * as threeTypes from 'three';
import type { DrawRecord } from './drawrecord';
import type * as partTypes from './threeparts';

export const isLit = (parts: partTypes.MaterialParts): boolean => parts.needsLights === true;

/** The environment of its own that a material asks for. */
const environmentOf = (m: threeTypes.Material): threeTypes.Texture | null =>
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the lit kinds have it, and it is a texture
  'envMap' in m ? ((m.envMap ?? null) as threeTypes.Texture | null) : null;

const hasFog = (scene: threeTypes.Object3D): boolean => 'fog' in scene && scene.fog !== null && scene.fog !== undefined;

export class RenderFacts {
  /** The number of this render (a new one when the programs got the values of another camera meanwhile). */
  serial = 0;
  readonly shadows: Partial<Record<string, readonly unknown[]>> = {};
  /** Its target, camera and scene are of the usual kind. */
  readonly usual: boolean;
  /** The version of the lights, once a lit mesh was drawn. */
  private lights: number | undefined;
  /** The environment three made for each one a material asks for (null: the scene's). */
  private readonly environments = new Map<threeTypes.Texture | null, threeTypes.Texture | null | undefined>();

  constructor(
    renderer: threeTypes.WebGLRenderer,
    scene: threeTypes.Object3D,
    readonly camera: threeTypes.Camera,
  ) {
    this.usual =
      renderer.getRenderTarget() !== null &&
      !('isArrayCamera' in camera) &&
      !hasFog(scene) &&
      renderer.clippingPlanes.length === 0 &&
      !renderer.localClippingEnabled;
  }

  /** three drew with `material`: what it worked out for the lights stands for the whole render. */
  learn(material: threeTypes.Material, parts: partTypes.MaterialParts): void {
    if (isLit(parts)) {
      this.lights = parts.lightsStateVersion;
      this.environments.set(environmentOf(material), parts.envMap);
    }
  }

  /** three's lights, shadow maps and environment of this render are known, and the record's program is made for them. */
  suits({ look, cut }: DrawRecord): boolean {
    const { parts, env } = look;
    return (
      !isLit(parts) ||
      (parts.lightsStateVersion === this.lights &&
        this.environments.has(env) &&
        this.environments.get(env) === parts.envMap &&
        (cut.render === this.serial || cut.shadows.every(([name]) => this.shadows[name])))
    );
  }
}
