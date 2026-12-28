// A far PC made from the machine that stands (docs/render/farpc.md "How it is made"), in steps of a few milliseconds: the parts are copied, a worker finds the
// shape, the pictures are taken, its programs link, and each of its meshes draws once with no size.
import type * as threeTypes from 'three';
import { startPrograms, startShadowPrograms } from '@/core/render/three/compile';
import { shapeOf } from './job';
import { FarModel } from './model';
import { linkedSteps, paintSteps } from './paint';
import { partSteps } from './read';
import type * as shapeTypes from './shape/types';
import type * as takeTypes from './take';

/** What a step gives when the next one can only come in a later frame: a worker or the driver has the work. */
export type Wait = 'wait';

/** The most triangles of the body; the glass and the glow come on top. */
export const BODY_TRIS = 7600;

/** Where a far PC will stand. */
export interface Place {
  renderer: threeTypes.WebGLRenderer;
  scene: threeTypes.Scene;
  camera: threeTypes.Camera;
}

/** Waits for a promise, a frame at a time. */
function* settled<T>(p: Promise<T>): Generator<Wait, T> {
  const end: { got?: { value: T }; failed?: { why: unknown } } = {},
    watch = async (): Promise<void> => {
      try {
        end.got = { value: await p };
      } catch (error) {
        end.failed = { why: error };
      }
    };
  void watch();
  for (;;) {
    if (end.failed) {
      throw new Error('no shape for a far PC', { cause: end.failed.why });
    }
    if (end.got) {
      return end.got.value;
    }
    yield 'wait';
  }
}

/** The model of what was taken, its atlas `side` texels wide, from pictures `fine` times as wide. `ready` has it before its programs start (Low's shade on its material). */
export function* madeSteps(
  { renderer, scene, camera }: Place,
  { reading, studio, glass, glow }: takeTypes.Taking,
  { side, fine, ready }: { side: number; fine: number; ready: (m: FarModel) => void },
): Generator<Wait | undefined, FarModel> {
  const { sources, rotors, lo, hi } = reading,
    parts = yield* partSteps(sources),
    shape: shapeTypes.ShapeOut = yield* settled(shapeOf({ parts, rotors, lo, hi, tris: BODY_TRIS, atlas: side }));
  yield;
  const atlas = yield* paintSteps(renderer, { sources, shape, studio, side, fine }),
    model = new FarModel({ shape, rotors, atlas, glass, glow, lo, hi });
  let whole = false;
  try {
    ready(model);
    yield;
    const programs = startPrograms(renderer, model.root, { cam: camera, scene });
    yield;
    programs.push(...startShadowPrograms(renderer, scene, { cam: camera, root: model.root }));
    yield* linkedSteps(programs);
    scene.add(model.root);
    for (const _ of model.trial()) {
      yield 'wait';
    }
    whole = true;
    return model;
  } finally {
    if (!whole) {
      model.dispose();
    }
  }
}
