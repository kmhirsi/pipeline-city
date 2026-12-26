import { BoxGeometry, DirectionalLight, Mesh, MeshBasicMaterial, Scene, WebGLRenderTarget } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SUN_SHARES, SunShares } from './sunshares';

const CASTERS = 20;

describe('SunShares', () => {
  let scene: Scene,
    casters: Mesh[],
    shares: SunShares,
    { shadow } = new DirectionalLight(),
    clear = vi.fn<() => void>(),
    renderer = { clear };
  const first = new WebGLRenderTarget(4, 4);
  /** What each draw had in the scene, and the map it drew into. */
  let drew: Mesh[][];

  /** A render as three makes it: a new map if there is none, emptied, then the casters. */
  function draw(): void {
    shadow.map ??= new WebGLRenderTarget(4, 4);
    renderer.clear();
    shadow.matrix.makeScale(2, 2, 2);
    drew.push(casters.filter((m) => m.layers.isEnabled(0)));
  }
  function run(): void {
    shares.begin(scene, shadow, () => {
      shadow.matrix.makeScale(3, 3, 3);
    });
    for (let i = 0; i < SUN_SHARES; i++) {
      shares.step(renderer, shadow, draw);
    }
  }

  beforeEach(() => {
    scene = new Scene();
    casters = Array.from({ length: CASTERS }, () => new Mesh(new BoxGeometry(), new MeshBasicMaterial()));
    for (const m of casters) {
      m.castShadow = true;
      scene.add(m);
    }
    ({ shadow } = new DirectionalLight());
    shadow.map = first;
    clear = vi.fn<() => void>();
    renderer = { clear };
    drew = [];
    shares = new SunShares();
  });

  it('draws each caster once, into a map it empties once', () => {
    run();
    expect(drew).toHaveLength(SUN_SHARES);
    expect(drew.flat()).toHaveLength(CASTERS);
    expect(new Set(drew.flat()).size).toBe(CASTERS);
    expect(clear).toHaveBeenCalledOnce();
    expect(renderer.clear).toBe(clear);
  });

  it('shows the last map with its own matrix until the new one is whole', () => {
    const was = shadow.matrix.clone();
    shares.begin(scene, shadow, () => {
      shadow.matrix.makeScale(3, 3, 3);
    });
    for (let i = 0; i < SUN_SHARES - 1; i++) {
      shares.step(renderer, shadow, draw);
      expect(shadow.map).toBe(first);
      expect(shadow.matrix.equals(was)).toBe(true);
      expect(shares.busy).toBe(true);
    }
    shares.step(renderer, shadow, draw);
    expect(shadow.map).not.toBe(first);
    expect(shadow.matrix.equals(was)).toBe(false);
    expect(shares.busy).toBe(false);
  });

  it('keeps two maps and no more: the next one goes into the first', () => {
    run();
    run();
    expect(shadow.map).toBe(first);
  });
});
