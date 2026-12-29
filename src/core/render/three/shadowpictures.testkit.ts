// A renderer for the tests of the shadow cache: its depth pictures are sets of what was drawn into them.
import { Mesh } from 'three';
import type * as threeTypes from 'three';

type SpotLight = threeTypes.SpotLight;

const noop = (): void => undefined;
const none = (): null => null;
const zero = (): number => 0;
const isMesh = (o: threeTypes.Object3D): o is Mesh => o instanceof Mesh;

const depthOf = (l: SpotLight): unknown => l.shadow.map?.depthTexture;

/** What a caster leaves in a picture: which one, and where it stood. */
export const mark = (m: Mesh): string => `${m.id}@${m.matrixWorld.elements[12]}`;

/** The marks of what `root` shows to `cam`, as three's shadow pass walks it. */
export function marksOf(root: threeTypes.Object3D, cam: threeTypes.Camera): string[] {
  if (!root.visible) {
    return [];
  }
  const own = isMesh(root) && root.castShadow && root.layers.test(cam.layers) ? [mark(root)] : [];
  return [...own, ...root.children.flatMap((c) => marksOf(c, cam))];
}

/** A renderer whose depth pictures are the sets of the marks drawn into them. */
export class Pictures {
  readonly shadowMap = {
    render: (ls: SpotLight[], root: threeTypes.Object3D): void => {
      this.draw(ls, root);
    },
    autoUpdate: true,
  };
  readonly state = { setScissorTest: noop, buffers: { depth: { setMask: noop } } };
  readonly initRenderTarget = noop;
  readonly setRenderTarget = noop;
  /** The casters drawn. */
  draws = 0;
  private readonly held = new Map<unknown, Set<string>>();
  private bound: unknown = null;

  constructor(private readonly cam: threeTypes.Camera) {}

  readonly clear = (): void => {
    this.held.set(this.bound, new Set());
  };
  readonly getRenderTarget = none;
  readonly getActiveCubeFace = zero;
  readonly getActiveMipmapLevel = zero;
  readonly copyTextureToTexture = (from: unknown, to: unknown): void => {
    this.held.set(to, new Set(this.held.get(from)));
  };

  of(l: SpotLight): ReadonlySet<string> {
    return this.held.get(depthOf(l)) ?? new Set();
  }

  private draw(ls: readonly SpotLight[], root: threeTypes.Object3D): void {
    for (const l of ls) {
      this.bound = depthOf(l);
      this.clear();
      const marks = marksOf(root, this.cam);
      this.draws += marks.length;
      this.held.set(this.bound, new Set([...(this.held.get(this.bound) ?? []), ...marks]));
      l.shadow.needsUpdate = false;
    }
  }
}
