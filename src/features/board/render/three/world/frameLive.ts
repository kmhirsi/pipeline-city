/* oxlint-disable import/max-dependencies -- the frame steps every live layer, each in its own module */
// The frame's live layers (board3d.ts): the machine's detail, the dies' replay at the game's pace, the particles, the lenses, the board's
// traffic, the tutorial's cues, the bakes, and the room at its hour.
import { booted, workMs } from '@/app/boot';
import { speed, zoomSlowOn, zoomSlowdown } from '@/app/store';
import { worldPace, zoomSlow } from '@/core/render/lod/lod';
import { TEXTURE_LEVELS } from '@/core/render/three/artlod';
import { CYCLES_PER_SEC } from '@/features/cpu/render/die/diemotion';
import { fleetNow } from '@/features/business/ui/laptopState';
import type { FrameStep } from '../chips3d';
import { airconStep } from './aircon';
import { besideLod, placeStep } from './beside';
import { roomStep } from './frameRoom';
import { atMachine } from './machineview';
import { rackMoves, rackStep } from './racks';
import { shelvesFollow } from './shelves';
import { smallStep } from './smallswitches';
import { lensRoom, spotOf } from './pcs';
import type { Graphics, Snapshot } from './types';
import { wallPcsStep } from './wallpcs';
import type { World } from './world';

/** What a step of the frame reads: the snapshot, the step (s), the pixel ratio and the settings. */
export interface Step {
  s: Snapshot | null;
  dt: number;
  ratio: number;
  g: Graphics;
}

/** The dies' replay: at the game's pace, slower as the camera comes in so a block can be followed (as board.ts); the HUD says so. */
const layersStep = (w: World, { s, dt, ratio, g }: Step): FrameStep => {
  const { stage, held, live, cam } = w,
    { camera, near, H } = stage;
  besideLod(w, { dpr: ratio * (TEXTURE_LEVELS[g.textures] ?? 1), dt });
  const scale = worldPace(speed.peek()),
    // (the zoom at the PC, or at a processor of the server in view)
    zoom = atMachine(cam.view, spotOf(held)) ? H / cam.view.height : (held.racks.life?.zoom ?? 0),
    pace = zoomSlowOn.peek() && zoom > 0 ? zoomSlow(zoom, CYCLES_PER_SEC, scale) : scale,
    step = { dt: dt * pace, paused: speed.peek() <= 0, dpr: ratio },
    note = scale > 0 ? Math.round((pace / scale) * 100) / 100 : 1;
  if (zoomSlowdown.peek() !== note) {
    zoomSlowdown.value = note;
  }
  live.chips.frame(camera, H, step);
  live.fx.frame(s, dt * worldPace(speed.peek()));
  live.lens.frame({
    cam: near,
    H,
    s,
    dt: dt * worldPace(speed.peek()),
    dpr: ratio,
    machine: held.machine,
    room: lensRoom(held),
    aside: held.racks.life?.overlays.aside === true,
  });
  const on = held.machine !== null;
  live.boardLive.frame({ cam: near, H, s, gdt: dt * pace, paused: speed.peek() <= 0, dpr: ratio, on });
  held.room?.setScreenImage(live.boardLive.screen);
  // (the laptop wakes as a flight to it starts, and sleeps once the eye has left)
  if (held.room?.laptop?.look([cam.goal, cam.view], { business: s?.business, servers: fleetNow }) === true) {
    stage.demand.ask();
  }
  w.hands.cues.frame(cam.menu ? null : s);
  // (the first frame of a new picture has its programs to start: the drawings wait for the next, `frameGate.ts`)
  if (held.warmed) {
    stage.bakes.run(workMs(6), booted.peek());
  }
  return step;
};

/** The live layers and the room; the room's hour and the jacks' lights, for the eye and the machine. */
export const liveStep = (w: World, p: Step): ReturnType<typeof roomStep> => {
  placeStep(w);
  const step = layersStep(w, p),
    hour = roomStep(w, p);
  rackMoves(w, Math.min(0.1, p.dt));
  rackStep(w, w.clock.air / 1000, step);
  shelvesFollow(w);
  smallStep(w, w.clock.air / 1000);
  wallPcsStep(w.held);
  airconStep(w, w.clock.air / 1000);
  return hour;
};
