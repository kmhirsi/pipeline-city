// The frame's live layers (board3d.ts): the machine's detail, the dies' replay at the game's pace, the particles, the lenses, the board's
// traffic, the tutorial's cues, the bakes, and the room at its hour.
import { speed, zoomSlowOn, zoomSlowdown } from '@/app/store';
import { worldPace, zoomSlow } from '@/core/render/lod/lod';
import { TEXTURE_LEVELS } from '@/core/render/three/artlod';
import { CYCLES_PER_SEC } from '@/features/cpu/render/die/diemotion';
import { keyInAir } from '@/features/room/render/three/room3d/keys';
import { showKey } from '../machine/rigs';
import { dayStep } from './clock';
import { atMachine } from './machineview';
import type { Graphics, Snapshot } from './types';
import type { World } from './world';

/** What a step of the frame reads: the snapshot, the step (s), the pixel ratio and the settings. */
export interface Step {
  s: Snapshot | null;
  dt: number;
  ratio: number;
  g: Graphics;
}

/** The dies' replay: at the game's pace, slower as the camera comes in so a block can be followed (as board.ts); the HUD says so. */
const layersStep = (w: World, { s, dt, ratio, g }: Step): void => {
  const { stage, held, live, cam } = w,
    { camera, H } = stage;
  held.machine?.lod(camera, H, ratio * (TEXTURE_LEVELS[g.textures] ?? 1));
  const scale = worldPace(speed.peek()),
    slow = zoomSlowOn.peek() && atMachine(cam.view),
    pace = slow ? zoomSlow(H / cam.view.height, CYCLES_PER_SEC, scale) : scale,
    note = scale > 0 ? Math.round((pace / scale) * 100) / 100 : 1;
  if (zoomSlowdown.peek() !== note) {
    zoomSlowdown.value = note;
  }
  live.chips.frame(camera, H, { dt: dt * pace, paused: speed.peek() <= 0, dpr: ratio });
  live.fx.frame(s, dt * worldPace(speed.peek()));
  live.lens.frame({ cam: camera, H, s, dt: dt * worldPace(speed.peek()), dpr: ratio, machine: held.machine });
  const on = held.machine !== null;
  live.boardLive.frame({ cam: camera, H, s, gdt: dt * pace, paused: speed.peek() <= 0, dpr: ratio, on });
  held.room?.setScreenImage(live.boardLive.screen);
  // (the laptop wakes as a flight to it starts, and sleeps once the eye has left)
  if (held.room?.laptop?.look([cam.goal, cam.view], s?.business) === true) {
    stage.demand.ask();
  }
  w.hands.cues.frame(cam.menu ? null : s);
  stage.bakes.run(6);
};

/** The monitor's screen as the room shows it. */
const screenOf = (s: Snapshot | null) => ({
  live: s?.monitorLive === true && s.powered && Boolean(s.display),
  text: s?.display ?? '',
});

/** The network as the room shows it: the router's and the plan's tiers. */
const netOf = (s: Snapshot | null) => ({
  router: s ? Number(/\d+$/u.exec(s.net?.router?.id ?? '')?.[0] ?? 0) : 1,
  isp: Number(/\d+$/u.exec(s?.net?.isp?.id ?? '')?.[0] ?? 0),
});

/** The room at its hour (real time at any game speed, held in a pause and at Low: `Clock.day`); the Ethernet jacks' lights as they stand (`LinkLeds.step`). */
const roomStep = (w: World, { s, dt, g }: Step): { hour: number; net: ReturnType<World['live']['leds']['step']> } => {
  const hour = dayStep(w.clock, g, dt * Math.min(1, speed.peek()));
  const net = w.live.leds.step(s, dt * worldPace(speed.peek()));
  w.held.room?.frame(
    {
      hour,
      screen: screenOf(s),
      ...netOf(s),
      t: w.clock.gt / 1000,
      air: w.clock.air / 1000,
      tick: s?.baseTick ?? null,
      net,
    },
    dt,
  );
  if (w.held.machine && w.held.room) {
    showKey(w.held.machine, keyInAir(w.held.room));
  }
  return { hour, net };
};

/** The live layers and the room; the room's hour and the jacks' lights, for the eye and the machine. */
export const liveStep = (w: World, p: Step): ReturnType<typeof roomStep> => {
  layersStep(w, p);
  return roomStep(w, p);
};
