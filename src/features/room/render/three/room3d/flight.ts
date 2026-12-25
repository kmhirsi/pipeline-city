// A key's letter in 3D (`mailpath.ts` has the poses): the envelope and its flap, the key it carries, and where they are at a time on the
// game's clock. A new key flies from the letter onto the heap; a finished one flies the same path backwards, from the port into the letter.
import { DoubleSide, Group, Mesh, Quaternion, Shape, ShapeGeometry, Vector3 } from 'three';
import { softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { MANILA, PAPER } from '../palette';
import { HEAP } from './heapslots';
import { keyGeos, keyMats } from './heap';
import { ENV_H, ENV_W, MAIL_S, keyPose, letterPose } from './mailpath';
import type { KeyEnd, MeshStandardMaterial, P3 } from './types';

/** A letter on its way: the key's id and model, the envelope, its flap and their materials, the key's end and how it lies there, when it set out. `out`: a finished key going back. */
export interface Flight {
  id: number;
  key: Group;
  env: Group;
  flap: Mesh;
  mats: MeshStandardMaterial[];
  end: KeyEnd;
  q: Quaternion;
  out: boolean;
  t0: number;
}

/** The key upright in the letter: its plug down, its broad face to the room. */
const UPRIGHT = new Quaternion()
  .setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2)
  .multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2));
/** How far the key is behind the letter's paper while it is inside (the paper hides it), and the open flap behind the key. */
const KEY_BACK = 90,
  FLAP_BACK = 170;

/** Where the letter comes to rest (3D): over the heap, a little west of its middle, at about head height over the desk (`top`). */
export const stageAt = (top: number): P3 => ({ x: (HEAP.x0 + HEAP.x1) / 2 - 600, y: top + 3600, z: HEAP.z0 + 900 });

/** The envelope: paper, and its flap, which turns about the top edge. */
function envelope(): { env: Group; flap: Mesh; mats: MeshStandardMaterial[] } {
  const paper = mat(PAPER, { roughness: 0.8 }),
    darker = mat(MANILA, { roughness: 0.8 }),
    env = new Group();
  for (const m of [paper, darker]) {
    m.transparent = true;
    m.side = DoubleSide;
  }
  env.add(softBox({ x: -ENV_W / 2, y: -ENV_H / 2, w: ENV_W, h: ENV_H }, -20, 20, paper, 20));
  const tri = new Shape();
  tri
    .moveTo(-ENV_W / 2, 0)
    .lineTo(ENV_W / 2, 0)
    .lineTo(0, -ENV_H * 0.55)
    .closePath();
  const flap = new Mesh(new ShapeGeometry(tri), darker);
  flap.position.set(0, ENV_H / 2, 24);
  env.add(flap);
  return { env, flap, mats: [paper, darker] };
}

/** The key that flies: the heap's three pieces as plain meshes, its cap in `col`. */
function flyingKey(col: string): Group {
  const g = new Group(),
    mats = keyMats();
  mats[1]?.color.set(col);
  for (const [i, geo] of keyGeos().entries()) {
    g.add(new Mesh(geo, mats[i]));
  }
  return g;
}

/** A new letter for key `id` (its cap `col`), to `end` where it lies as `q`; `out`: it flies backwards, from `end` into the letter. */
export function makeFlight(
  parent: Group,
  { id, col, end, q }: { id: number; col: string; end: KeyEnd; q: Quaternion },
  out: boolean,
): Flight {
  const e = envelope(),
    key = flyingKey(col);
  e.env.visible = false;
  key.visible = false;
  parent.add(e.env, key);
  return { id, key, env: e.env, flap: e.flap, mats: e.mats, end, q, out, t0: -1 };
}

/** The letter and its key at game time `t`; true once it is over (the key on the heap, or gone with its letter). */
export function poseFlight(f: Flight, t: number, stage: P3): boolean {
  if (f.t0 < 0) {
    f.t0 = t;
  }
  const u = Math.min(1, Math.max(0, (t - f.t0) / MAIL_S)),
    v = f.out ? 1 - u : u,
    lp = letterPose(v),
    kp = keyPose(v, { ...stage, z: stage.z - KEY_BACK }, f.end);
  f.env.position.set(stage.x + lp.x, stage.y + lp.y, stage.z);
  f.env.rotation.z = lp.rot;
  f.flap.scale.y = Math.abs(lp.flap) < 0.02 ? 0.02 : lp.flap;
  f.flap.position.z = lp.flap > 0 ? 24 : -FLAP_BACK;
  for (const m of f.mats) {
    m.opacity = lp.alpha;
  }
  f.env.visible = lp.alpha > 0.01;
  f.key.visible = kp.phase !== 'wait';
  f.key.position.set(kp.p.x, kp.p.y, kp.p.z);
  f.key.quaternion.copy(UPRIGHT).slerp(f.q, kp.turn);
  return u >= 1;
}
