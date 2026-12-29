/* oxlint-disable import/max-dependencies -- a frame is the steps of the modules it names */
// The 3D world's frame (board3d.ts), step by step: what holds it back, the view, the live layers and the room, the machine and the outline,
// the eye, the draw and the light. `requestAnimationFrame` calls it again after every step (`runWorld`).
import { effective, loopLimit } from '@/app/graphics';
import { stillAsked } from '@/app/menu/stillTool';
import { speed } from '@/app/store';
import { frameTook } from '@/core/render/three/spare';
import { drawStep, meterStep } from './frameDraw';
import { eyeStep } from './frameEye';
import { autoAdjust, heldBack, swapNext, warmStep } from './frameGate';
import { caseStep } from './frameCase';
import { liveStep } from './frameLive';
import { probeStep, revealStep, tierStep } from './frameProbe';
import { viewStep } from './frameView';
import { laterStep } from './later';
import type { World } from './world';

/** One frame of the world at `now` (the rAF's time). */
export function frame(w: World, now: number): void {
  const t0 = performance.now(); // the frame work time (CPU in this callback) for `TierWatch`
  const g = effective.peek(),
    fps = loopLimit(g.fps, document.hasFocus());
  if (heldBack(w, now, fps)) {
    return;
  }
  autoAdjust(w, now, { g, fps });
  const { clock, stage } = w;
  const rawDt = Math.max(0, (now - clock.last) / 1000),
    dt = Math.min(0.1, rawDt),
    ratio = stage.renderer.getPixelRatio(),
    // (the first live frame is the moment of the still over it: nothing moves before that has gone)
    goes = clock.revealed && !stillAsked() ? dt * 1000 : 0;
  clock.last = now;
  clock.gt += goes * speed.value;
  clock.air += goes * Math.min(1, speed.value);
  swapNext(w);
  const s = w.held.snap;
  viewStep(w, dt);
  const was = w.held.machine,
    { hour, net } = liveStep(w, { s, dt, ratio, g });
  caseStep(w, s, { dt, net });
  if (w.held.machine !== was) {
    // (a new machine, a new case with its room, or the other PC came in this step: it takes the hour, its lamps, its screens and its detail before it draws)
    liveStep(w, { s: w.held.snap, dt: 0, ratio, g });
  }
  const eye = eyeStep(w, hour);
  if (warmStep(w, now)) {
    return;
  }
  const draw = drawStep(w, { now, g, near: eye.near, gain: eye.gain });
  meterStep(w, { draw, eye, dt });
  probeStep(w, { now, draw, s, g });
  tierStep(w, { now, draw, g, fps, rawDt, t0 });
  revealStep(w, now);
  laterStep(w);
  const took = performance.now() - t0;
  frameTook(took);
  clock.gate.drew(took);
}
