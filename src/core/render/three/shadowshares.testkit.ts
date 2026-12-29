// A shadow cache over pictures that are sets of what was drawn into them (`shadowshares.test.ts`).
import { assert } from 'vitest';
import { BoxGeometry, DepthTexture, Mesh, PerspectiveCamera, Scene, SpotLight, WebGLRenderTarget } from 'three';
import type * as threeTypes from 'three';
import { alwaysMoves } from './shadowcasters';
import { Pictures, marksOf } from './shadowpictures.testkit';
import { ShadowCache, catchUp } from './shadows';

const isRenderer = (x: unknown): x is threeTypes.WebGLRenderer =>
  typeof x === 'object' && x !== null && 'shadowMap' in x;
const SHAPE = new BoxGeometry();
/** A caster at `x`. */
export const box = (x = 0): Mesh => {
  const m = new Mesh(SHAPE);
  m.castShadow = true;
  m.position.x = x;
  return m;
};
const lampOf = (): SpotLight => {
  const l = new SpotLight();
  l.castShadow = true;
  l.position.z = 50;
  l.shadow.autoUpdate = false;
  l.shadow.needsUpdate = true;
  l.shadow.map = new WebGLRenderTarget(4, 4, { depthTexture: new DepthTexture(4, 4) });
  return l;
};
/** A scene of `n` casters with a door that always moves, and some lamps, at rest. */
export class Rig {
  readonly scene = new Scene();
  readonly door = box(5);
  readonly parts: Mesh[];
  readonly lights: SpotLight[];
  readonly cache: ShadowCache;
  private readonly cam = new PerspectiveCamera();
  private readonly pictures = new Pictures(this.cam);
  private readonly r: threeTypes.WebGLRenderer;
  private now = 0;

  constructor(n: number, lamps = 2) {
    this.parts = Array.from({ length: n }, (_, i) => box(i % 7));
    this.lights = Array.from({ length: lamps }, () => lampOf());
    alwaysMoves(this.door);
    this.scene.add(this.door, ...this.parts, ...this.lights);
    const r: unknown = this.pictures;
    assert(isRenderer(r));
    this.r = r;
    this.cache = new ShadowCache(r);
    this.rest();
  }

  /** One frame: its maps, then the scan. Returns the casters it drew. */
  frame(): number {
    this.now += 16;
    this.pictures.draws = 0;
    this.scene.updateMatrixWorld(true);
    this.r.shadowMap.render(this.lights, this.scene, this.cam);
    for (const l of this.cache.scan(this.scene, this.now) ? this.lights : []) {
      catchUp(l);
    }
    return this.pictures.draws;
  }

  /** `n` frames. Returns the most casters that one of them drew. */
  frames(n: number): number {
    return Math.max(...Array.from({ length: n }, () => this.frame()));
  }

  /** Frames until all is drawn and stands still. Returns the most casters that one of them drew. */
  rest(): number {
    const most = this.frames(400);
    assert(!this.cache.pending);
    return most;
  }

  /** The first light. */
  get lamp(): SpotLight {
    const [l] = this.lights;
    assert(l);
    return l;
  }

  part(i: number): Mesh {
    const m = this.parts[i];
    assert(m);
    return m;
  }

  /** The first `n` parts go from view. */
  hide(n: number): void {
    for (const m of this.parts.slice(0, n)) {
      m.visible = false;
    }
  }

  /** Is `at` in the map of every light? */
  shows(at: string): boolean {
    return this.lights.every((l) => this.pictures.of(l).has(at));
  }

  /** Is each light's map the one that a full redraw makes? */
  get right(): boolean {
    const all = new Set(marksOf(this.scene, this.cam));
    return this.lights.every((l) => {
      const held = this.pictures.of(l);
      return held.size === all.size && [...all].every((m) => held.has(m));
    });
  }
}
