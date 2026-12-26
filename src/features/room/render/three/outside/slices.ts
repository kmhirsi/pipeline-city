// One picture of the city drawn over a few frames (`cityflow.ts`): the city's meshes in lots of about the same cost, a lot a frame, into one
// target that keeps its colour and its depth between them. The scene stands still meanwhile, so the picture is the one a single draw makes:
// the depth settles which surface shows, in any order, and what is seen through goes last.
import { InstancedMesh } from 'three';
import type * as threeTypes from 'three';
import { holdShadowMaps } from '@/core/render/three/shadowhold';
import type * as shadowholdTypes from '@/core/render/three/shadowhold';
import { isMesh } from './parts';
import { drawn } from './sweep';
import { DEPTH } from './towers/prepass';

type Mesh = threeTypes.Mesh;

/**
 * What a mesh costs to draw (ms of a RTX 5080 at 2560x1440): a share that each mesh has, one for each million of the triangles it shows, and a
 * ring of facades (`FACADE`: it has its depth as a child, `towers/prepass.ts`) far more than all the rest, for the walls it covers the window with.
 */
const MESH_COST = 0.005,
  MILLION_COST = 0.4,
  FACADE = 0.24;
/** With those facades: the first lot's other work (the strip of clouds, the empty target), and the last one's (the samples' copy, the glow). */
const FIRST_COST = 0.5,
  LAST_COST = 0.4;

/** The same for the first lot of the sun's map (million triangles): it covers most of an empty map, the later ones hide behind it. */
const FIRST_MAP = 0.15;

const isFacade = (m: Mesh): boolean => m.children.some((c) => c.name === DEPTH);

const materialOf = (m: Mesh): threeTypes.Material | undefined => [m.material].flat()[0];

/** The triangles a mesh draws, in millions. */
function millions(m: Mesh): number {
  const { start, count } = m.geometry.drawRange,
    n = Math.max(0, Math.min(count, drawn(m.geometry) - start));
  return (n * (m instanceof InstancedMesh ? m.count : 1)) / 3e6;
}

/** Seen through: drawn after all that is not. */
const late = (m: Mesh): number => (materialOf(m)?.transparent === true ? 1 : 0);

/** What the scene draws, in the order of the lots: by render order, the opaque before what is seen through. */
function drawnOf(scene: threeTypes.Object3D): Mesh[] {
  const out: Mesh[] = [];
  scene.traverseVisible((o) => {
    if (isMesh(o) && o.layers.isEnabled(0) && millions(o) > 0) {
      out.push(o);
    }
  });
  return out.toSorted((a, b) => late(a) - late(b) || a.renderOrder - b.renderOrder);
}

/** How `lotsOf` deals: the runs, an item's cost, what the first and the last run cost besides, and what must go in the last one whatever it costs. */
interface Deal<T> {
  n: number;
  cost: (t: T) => number;
  first: number;
  last: number;
  stay: (t: T) => boolean;
}

/** `items` in `n` runs of about the same cost, in order. */
export function lotsOf<T>(items: readonly T[], { n, cost, first, last, stay }: Deal<T>): T[][] {
  const each = (items.reduce((a, t) => a + cost(t), first) + last) / n,
    lots = Array.from({ length: n }, (): T[] => []);
  let done = first;
  for (const t of items) {
    const c = cost(t),
      at = stay(t) ? n - 1 : Math.min(n - 1, Math.floor((done + c / 2) / each));
    lots[at]?.push(t);
    done += c;
  }
  return lots;
}

export class Slices {
  private lots: Mesh[][] = [];
  private at = 0;

  /** A new picture of `scene` in `n` lots. */
  begin(scene: threeTypes.Object3D, n: number): void {
    this.at = 0;
    const all = drawnOf(scene),
      dear = all.some((m) => isFacade(m)) ? 1 : 0;
    this.lots = lotsOf(all, {
      n,
      cost: (m) => (isFacade(m) ? FACADE : MESH_COST) + millions(m) * MILLION_COST,
      first: dear * FIRST_COST,
      last: dear * LAST_COST,
      stay: (m) => late(m) > 0,
    });
  }

  /** What of `scene` casts a shadow, in `n` lots, for the sun's map: its triangles are all it costs. */
  beginMap(scene: threeTypes.Object3D, n: number): void {
    this.at = 0;
    const casters = drawnOf(scene).filter((m) => m.castShadow);
    this.lots = lotsOf(casters, { n, cost: millions, first: FIRST_MAP, last: 0, stay: () => false });
  }

  /** The next lot is the first. */
  get first(): boolean {
    return this.at === 0;
  }

  /** The next lot is the last. */
  get last(): boolean {
    return this.at >= this.lots.length - 1;
  }

  /**
   * Runs `draw` with only the next lot in the scene, and no shadow map: a lot has not every caster, and three binds the target again after a map,
   * by its samples then (none, `cityflow.ts`), so the lot went to another buffer and was lost.
   */
  next(maps: shadowholdTypes.MapSwitch, draw: () => void): void {
    this.only(() => {
      holdShadowMaps(maps, draw);
    });
  }

  /** Runs `draw` with only the next lot in the scene. */
  only(draw: () => void): void {
    const now = this.at++,
      hid: [Mesh, number][] = [];
    for (const [i, lot] of this.lots.entries()) {
      if (i === now) {
        continue;
      }
      for (const m of lot) {
        // (layers, not `visible`: a mesh's children draw in their own lots)
        hid.push([m, m.layers.mask]);
        m.layers.mask = 0;
      }
    }
    draw();
    for (const [m, mask] of hid) {
      m.layers.mask = mask;
    }
  }
}
