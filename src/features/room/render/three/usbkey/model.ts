// A client key's model (docs: room.md "The client keys"): one mesh, its colours on its vertices and its pictures on the keys' one sheet, so a key draws
// at once and a whole heap does (`room3d/heap.ts`). `near`: the model with its bevels, holes and digits; else the stand-in from afar.
import { Group, Mesh } from 'three';
import { noStandIn } from '@/core/render/three/lightmapmix';
import { mat } from '@/core/render/three/materials';
import { paletteOf } from '@/core/render/three/palettematerial';
import { bodyOf } from './forms';
import { Kit } from './pieces';
import { plug } from './plug';
import { keySheet } from './sheet';
import type { BufferGeometry, KeyLook, Material, MeshStandardMaterial, Object3D } from './types';

/** A key's two parts: its body with all that is on it, and its connector, which stays when the body fades. */
export interface KeyGeos {
  all: BufferGeometry;
  body: BufferGeometry;
  plug: BufferGeometry;
}

/** Another mesh over some of the corners of `g`: its indices from `a` to `b`. */
function part(g: BufferGeometry, a: number, b?: number): BufferGeometry {
  const out = g.clone().setIndex([...(g.index?.array ?? [])].slice(a, b));
  out.computeBoundingSphere();
  return out;
}

/** The last keys' shapes, by look: a key is built once for the heap, its letter, the hand and the port. */
const made = new Map<string, KeyGeos>();
const KEPT = 40;

export function keyGeos(look: KeyLook, near: boolean): KeyGeos {
  const id = `${look.form}|${look.kind}|${near ? look.no : 'far'}`,
    had = made.get(id);
  if (had) {
    return had;
  }
  const k = new Kit(near);
  bodyOf(k, look);
  const cut = k.length;
  plug(k);
  const all = k.bake(),
    out = {
      all,
      get body() {
        return part(all, 0, cut);
      },
      get plug() {
        return part(all, cut);
      },
    };
  made.set(id, out);
  for (const old of [...made.keys()].slice(0, Math.max(0, made.size - KEPT))) {
    made.get(old)?.all.dispose();
    made.delete(old);
  }
  return out;
}

/** The keys' material. No key takes the window's stand-in light: the desk under the heap is baked in shade. */
export function keyMat(): MeshStandardMaterial {
  const m = mat(0xff_ff_ff, { map: keySheet() });
  return paletteOf(noStandIn(m));
}

/** One key as a model of its own, in the air or in the hand. `m`: the material it shares with the heap (none: one of its own). */
export function keyModel(look: KeyLook, m: Material = keyMat()): Group {
  const g = new Group(),
    o = new Mesh(keyGeos(look, true).all, m);
  o.castShadow = true;
  o.receiveShadow = true;
  g.add(o);
  return g;
}

const isMesh = (o: Object3D): o is Mesh<BufferGeometry, Material> => o instanceof Mesh;
/** Take a key's model off the room. Its shape's buffers go (the next one loads them again), its material only if `own` to it. */
export function freeKey(g: Group, own: boolean): void {
  g.removeFromParent();
  g.traverse((o) => {
    if (isMesh(o)) {
      o.geometry.dispose();
      if (own) {
        o.material.dispose();
      }
    }
  });
}
