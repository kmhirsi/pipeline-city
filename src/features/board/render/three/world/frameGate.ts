/* oxlint-disable import/max-dependencies -- it asks each system if the frame may rest */
// What holds a frame of the 3D world back (board3d.ts): the frame rate's gate, a stage that covers the room, a new picture whose programs still
// link; and the auto-adjust's watch over slow frames.
import { autoStep, graphics, nextStep, watchFps } from '@/app/graphics';
import { played } from '@/app/store';
import { bootStage } from '@/app/boot';
import { standIn } from '@/app/firstSnapshot';
import { lampsMove } from '@/app/menu/lamps';
import { buildOpen, galleryOpen } from '@/core/ui/state';
import { startArtPrograms } from '@/core/render/three/artprograms';
import { linked, programDone, startShadowPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { startSlices } from '@/core/render/three/compileslices';
import { prime, sliceOf } from '@/core/render/three/linkwait';
import { cityChanging } from '@/features/room/render/three/room3d/citychange';
import { farPrograms } from '../far/ahead';
import { install } from './build';
import { resetWatches } from './clock';
import { buildsAside } from './pcs';
import { landed } from './partplay';
import { kitSteps } from './part-kit';
import type { World } from './world';
import type { Graphics } from './types';

/** The new picture's programs have linked: it draws from this frame on. */
const drawn = (w: World, now: number): void => {
  w.held.linking = null;
  w.clock.linkedAt = now;
  resetWatches(w.clock, now);
  w.stage.demand.ask();
  if (!w.clock.revealed) {
    bootStage('Lighting the room', 0.92);
  }
};

/**
 * Gallery or Build my PC (the main menu's, `Hud.tsx`) covers the whole screen with an opaque stage that draws in its own context: the room
 * is not drawn behind it. The canvas keeps its last picture and the room's time stands still, so it is the same on return. A new picture's
 * programs still link meanwhile (`warmed`, `linking`): a graphics change made there is ready on return.
 */
const covered = ({ clock, held }: World): boolean =>
  clock.revealed && held.warmed && !held.linking && !played.peek() && (galleryOpen.peek() || buildOpen.peek());

/** A stage covers the room: the frame stops here. (The frame rate the graphics settings show stays live: the page's, which the stage's draw sets.) */
const coveredTick = (w: World, now: number): boolean => {
  const { clock, stage } = w;
  if (covered(w)) {
    clock.wasCovered = true;
    clock.last = now;
    clock.meter.tick(now, stage.canvas.width, stage.canvas.height);
    return true;
  }
  if (clock.wasCovered) {
    clock.wasCovered = false;
    stage.demand.ask();
  }
  return false;
};

/** What a tick takes for the first uses (ms): nothing is drawn meanwhile, and the page has its turn between. */
const PRIME_MS = 12;
/** What a tick takes to start programs (ms): under a long task (50 ms), and most of the time between two ticks. */
const START_MS = 40;
/** About how many programs a first picture has: the bar must not run ahead while they start. */
const PROGRAMS = 120;

/** Are all the programs of the new picture linked and used once? A first use at the draw waits for the uploads of the whole scene (`prime`). */
const ready = (w: World, linking: compileTypes.Program[]): boolean => {
  const { held, clock } = w;
  // (the picture's programs start a slice at a time, then those of the parts that may come later: `pictureSteps`)
  if (held.kit && sliceOf(held.kit, START_MS)) {
    held.kit = null;
  }
  if (held.kit || !linked(linking)) {
    if (!clock.revealed) {
      bootStage(
        'Preparing the shaders',
        0.38 + (0.52 * linking.filter((p) => programDone(p)).length) / Math.max(linking.length, PROGRAMS),
      );
    }
    return false;
  }
  held.priming ??= [...new Set(linking)];
  return prime(held.priming, PRIME_MS);
};

/** A new picture's programs still link: nothing is drawn (the canvas keeps its last picture; the boot screen covers the first). */
const linkingTick = (w: World, now: number): boolean => {
  const { linking } = w.held;
  if (!linking) {
    return false;
  }
  if (!ready(w, linking)) {
    w.clock.last = now;
    return true;
  }
  drawn(w, now);
  return false;
};

/**
 * A game's room and machine are built beside what stands: once the lamps are down the picture stands still, and the build has the page's time. (The menu that
 * has just come lives on while the saved PC is built.)
 */
const gameTick = ({ held, clock }: World, now: number): boolean => {
  const still = held.game?.state === 'builds' && !lampsMove() && !standIn.peek();
  if (still) {
    clock.last = now;
  }
  return still;
};

/** True: the frame stops here (the gate, a covering stage, a game that is built, programs still linking). */
export const heldBack = (w: World, now: number, fps: number): boolean =>
  !w.clock.gate.ready(now, fps) || coveredTick(w, now) || gameTick(w, now) || linkingTick(w, now);

/** A weak GPU: when the frames stay slow, auto-adjust takes the next step down and stays there (`lowered`). */
export const autoAdjust = (w: World, now: number, at: { g: Graphics; fps: number }): void => {
  const { g, fps } = at;
  if (
    graphics.peek().auto &&
    // (a slow frame says nothing of the GPU while something is built between the frames)
    !buildsAside(w.held) &&
    !cityChanging() &&
    document.visibilityState === 'visible' &&
    w.clock.watch.tick((now - w.clock.last) / 1000, now, watchFps(g, fps))
  ) {
    const step = nextStep(graphics.peek(), autoStep.peek());
    if (step !== null) {
      autoStep.value = step;
    }
  }
};

/**
 * Starts the programs of a new picture, its lights as they stand now, a slice at a time; `add` takes them. Then those of all that
 * may come later: the parts' (`part-kit.ts`) and the far PCs'. Not at Low, which draws cheaper materials, made once the parts stand.
 */
function* pictureSteps({ held, stage }: World, add: (made: readonly compileTypes.Program[]) => void): Generator<void> {
  const { renderer, scene, camera: cam } = stage,
    { machine, room } = held;
  yield* startSlices(renderer, { scene, cam, fades: machine?.fades ?? [] }, add);
  add(startShadowPrograms(renderer, scene, { cam }));
  add(startArtPrograms(renderer, scene, cam));
  yield;
  add(room?.startPrograms(renderer, scene) ?? []);
  yield;
  add(stage.post.startPrograms(renderer));
  add(stage.probe.startPrograms(renderer));
  if (machine && held.cheaps.size === 0) {
    yield* kitSteps(stage, machine, add);
    add(farPrograms(stage));
  }
}

/** The first frame of a new picture: its programs start to link (`pictureSteps`). True: the frame stops here. */
export const warmStep = (w: World, now: number): boolean => {
  const { held } = w;
  if (held.warmed) {
    return false;
  }
  held.warmed = true;
  const linking: compileTypes.Program[] = [];
  held.linking = linking;
  held.priming = null;
  held.kit = pictureSteps(w, (made) => {
    linking.push(...made);
  });
  return linkingTick(w, now);
};

/** A new machine whose programs have linked takes the old one's place. */
export const swapNext = (w: World): void => {
  const { next } = w.held;
  if (next && linked(next.programs)) {
    // (the old machine's motions end, and the parts the new one came with play their way in: `partplay.ts`)
    landed(w.held.moves, next.m);
    install(w, next.m);
    w.held.next = null;
  }
};
