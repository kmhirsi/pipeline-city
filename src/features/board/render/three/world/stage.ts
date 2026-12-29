// The 3D world's stage (board3d.ts): the renderer and its scene, the picture's passes, the shadow maps, the 2D art's bakes, the draw on demand,
// the studio's light and the room's probe, and the canvas's size.
import { Group, PerspectiveCamera } from 'three';
import type * as threeTypes from 'three';
import { Post } from '@/core/render/three/post';
import { ShadowCache } from '@/core/render/three/shadows';
import { BakeQueue } from '@/core/render/three/artlod';
import { DrawGate, ViewWatch } from '@/core/render/three/ondemand';
import { shareTex } from '@/core/render/three/geometry';
import { stillFrames } from '@/core/render/three/drawsort';
import type * as drawsortTypes from '@/core/render/three/drawsort';
import { PROBE_CALM, Probe } from '@/core/render/three/probe';
import type { RenderContext } from '@/core/render/three/init';
import { startBaker } from '../bake';

export interface Stage extends RenderContext {
  /** The place of the PC in focus: what the live layers draw in the layout's points hangs here, and `near` is the camera as they have it (`placeStep`). */
  place: Group;
  near: PerspectiveCamera;
  host: HTMLElement;
  /** The canvas's size (CSS px). */
  W: number;
  H: number;
  post: Post;
  /** The shadow maps: a still picture per light, and only what moves drawn again (shadows.ts). */
  shadows: ShadowCache;
  /** The 2D art baked into textures for the 3D faces (machine3d.ts, bake.ts). */
  bakes: BakeQueue;
  /** The title's room is drawn on demand (docs/render/load.md "Draw on demand"): a frame when its picture changes, none while it stands. */
  demand: DrawGate;
  shift: ViewWatch;
  /** The materials' program ranks, for the opaque draws' order (`byProgram`). */
  ranks: drawsortTypes.ProgramRanks;
  /** The studio's light: the scene's only until the room's probe is ready (the first frames). */
  studio: threeTypes.Texture;
  /** The room's own light (`Held.roomEnv`). */
  probe: Probe;
}

/** The stage on the renderer of `ctx`, in the page's `host`. */
export function createStage(ctx: RenderContext, host: HTMLElement): Stage {
  const { scene, camera, renderer } = ctx;
  // the frame's CPU cuts (docs/render/three.md "The scene pass on the CPU"): the room and the machine stand still between edits, so their
  // matrices stay, and the opaque draws go in program order (`draw` in frameDraw.ts gives the ranks after each frame)
  const ranks = stillFrames(renderer, scene);
  const W = host.clientWidth,
    H = Math.max(1, host.clientHeight);
  const post = new Post({ renderer, scene, camera, w: W, h: H });
  const shadows = new ShadowCache(renderer, camera);
  const bakes = new BakeQueue();
  startBaker();
  const demand = new DrawGate(),
    shift = new ViewWatch();
  const env = scene.environment;
  if (!env) {
    throw new Error('the render context sets the studio light as the scene environment');
  }
  const studio = shareTex(env),
    place = new Group(),
    near = new PerspectiveCamera();
  place.name = 'place';
  scene.add(place);
  const probe = new Probe(200, 400_000, PROBE_CALM);
  return { ...ctx, place, near, host, W, H, post, shadows, bakes, demand, shift, ranks, studio, probe };
}
