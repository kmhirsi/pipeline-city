// A letter's envelope (`flight.ts`): a paper body with an edge, the two side folds and the bottom fold laid on its front, and the flap, a sheet of
// its own that turns about the top edge.
import { DoubleSide, Group, Mesh, Shape } from 'three';
import { extrude, softBox } from '@/core/render/three/geometry';
import { mat } from '@/core/render/three/materials';
import { MANILA, PAPER } from '../palette';
import { ENV_H, ENV_W } from './mailpath';
import type { MeshStandardMaterial } from './types';

/** The body's half thickness, a fold's thickness, and the flap's. */
const HALF = 20,
  FOLD = 12,
  SHEET = 14;
/** Half the width and the height of the folds, a little in from the paper's edge. */
const W = ENV_W / 2 - 8,
  H = ENV_H / 2 - 8;
/** The shut flap in front of the folds, and the open one behind the key, which stands behind the body. */
const FLAP_FRONT = HALF + 2 * FOLD + 4,
  FLAP_BACK = -170;

export interface Envelope {
  env: Group;
  flap: Mesh;
  mats: MeshStandardMaterial[];
}

/** A sheet of paper cut to `pts`, its back at depth `z`. */
function sheet(
  pts: readonly (readonly [number, number])[],
  z: number,
  look: { m: MeshStandardMaterial; t: number },
): Mesh {
  const s = new Shape();
  for (const [i, [x, y]] of pts.entries()) {
    if (i === 0) {
      s.moveTo(x, y);
    } else {
      s.lineTo(x, y);
    }
  }
  s.closePath();
  const geo = extrude(s, {
    depth: look.t - 6,
    bevelEnabled: true,
    bevelThickness: 3,
    bevelSize: 5,
    bevelOffset: -5,
    bevelSegments: 1,
  });
  const o = new Mesh(geo, look.m);
  o.position.z = z + 3;
  return o;
}

/** The two side folds, and the bottom one over them. */
function folds(paper: MeshStandardMaterial, darker: MeshStandardMaterial): Mesh[] {
  const sides = [-1, 1].map((k) =>
    sheet(
      [
        [k * W, H],
        [k * W, -H],
        [k * 60, -40],
      ],
      HALF,
      { m: darker, t: FOLD },
    ),
  );
  const bottom = sheet(
    [
      [-W, -H],
      [W, -H],
      [0, 90],
    ],
    HALF + FOLD,
    { m: paper, t: FOLD },
  );
  return [...sides, bottom];
}

/** The envelope, shut. Its papers can fade. */
export function envelope(): Envelope {
  const paper = mat(PAPER, { roughness: 0.8 }),
    darker = mat(MANILA, { roughness: 0.8 }),
    env = new Group(),
    mats = [paper, darker];
  for (const m of mats) {
    m.transparent = true;
    m.side = DoubleSide;
  }
  env.add(softBox({ x: -ENV_W / 2, y: -ENV_H / 2, w: ENV_W, h: ENV_H }, -HALF, HALF, paper, 20));
  env.add(...folds(paper, darker));
  const flap = sheet(
    [
      [-W, 0],
      [W, 0],
      [0, -ENV_H * 0.55],
    ],
    0,
    { m: darker, t: SHEET },
  );
  flap.position.set(0, ENV_H / 2 - 4, FLAP_FRONT);
  env.add(flap);
  for (const o of env.children) {
    o.castShadow = true;
    o.receiveShadow = true;
  }
  return { env, flap, mats };
}

/** The flap `open` 1 (shut) .. -1 (open): it turns about the top edge toward the room, and ends behind the key. */
export function turnFlap(flap: Mesh, open: number): void {
  const k = (1 - open) / 2;
  flap.rotation.x = -Math.PI * k;
  flap.position.z = FLAP_FRONT + (FLAP_BACK - FLAP_FRONT) * k;
}
