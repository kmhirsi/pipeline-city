// The frame's draw (board3d.ts), on demand (docs/render/load.md "Draw on demand"), and the metered eye's reading of what it drew.
import type { Graphics } from '@/app/graphics';
import { distanceOf } from '@/core/render/three/camera';
import { STILL_PX } from '@/core/render/three/ondemand';
import type { Eye } from './frameEye';
import type { World } from './world';

/**
 * The game draws every frame. The title's room draws when its picture changes: the sway moves it `STILL_PX` or more at the room's depths,
 * the city's beat comes (its cars, the cup's steam, the hour's light), the machine moves, the probe works, the eye is on its way, or something
 * asked (a new size, setting, theme, picture, part, tile or shadow). True: the frame drew.
 */
export const drawStep = (w: World, p: { now: number; g: Graphics; near: number; gain: number }): boolean => {
  const { stage, held, cam, clock } = w,
    { camera, canvas, demand, shift } = stage;
  const D = distanceOf(cam.view);
  // the city's beat is one frame, not a motion: it asks, so it draws no trailing frame after it
  if (held.room?.ambientDue === true) {
    demand.ask();
  }
  // the title's sway never stops: a frame that moves the picture by `STILL_PX` is one frame, not a motion with an end pose to show, so it
  // asks and draws no trailing frame (the picture a tick later would be the same within the limit). Without the sway, a settling view keeps its last frame.
  const moved = cam.menu && shift.shift(camera, canvas.width, canvas.height, D / 2, D * 1.5) >= STILL_PX,
    swaying = cam.menu && cam.sway > 0;
  if (moved && swaying) {
    demand.ask();
  }
  const busy =
    !cam.menu ||
    !clock.revealed ||
    held.machine?.moving === true ||
    stage.probe.busy ||
    held.bounces > 0 ||
    (p.near > 0 && held.eye.moving) ||
    (moved && !swaying);
  const draw = demand.want(p.now, busy);
  if (draw) {
    stage.post.fit(p.g.scale, { renderer: stage.renderer, w: stage.W, h: stage.H });
    // (the eye's subject is its target: the city behind it is out of the lens's focus, `outside/focus.ts`)
    const focus = { at: D, shows: cam.view.height };
    held.room?.drawOutside(stage.renderer, stage.scene, { camera, samples: p.g.msaa, focus, gain: p.gain });
    stage.post.render();
    stage.ranks.drew(stage.scene);
    shift.mark(camera, canvas.width, canvas.height);
  }
  return draw;
};

/** The metered eye reads the frame it drew, and eases toward its reading (`Eye`, as Build my PC's stage: `buildstage/look.ts`). */
export const meterStep = (w: World, p: { draw: boolean; eye: Eye; dt: number }): void => {
  const { eye } = w.held;
  // (the power lens darkens the picture on purpose: the eye holds where it stood, `Eye.hold`)
  eye.hold(p.eye.dark);
  eye.read(p.draw && p.eye.near > 0 ? w.stage.post.meter() : null);
  eye.step(p.dt);
};
