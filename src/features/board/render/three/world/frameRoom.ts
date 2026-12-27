// The frame's room (frameLive.ts): its hour, the monitor's screen, the network's lights and the keys, at the layout of the PC on its desk.
import { lampsStep } from '@/app/menu/lamps';
import { speed } from '@/app/store';
import { worldPace } from '@/core/render/lod/lod';
import { keyInAir } from '@/features/room/render/three/room3d/keys';
import { showKey } from '../machine/rigs';
import { dayStep } from './clock';
import type { Step } from './frameLive';
import { atDesk } from './pcs';
import type { Snapshot } from './types';
import type { World } from './world';

/** The monitor's screen as the room shows it. */
const screenOf = (s: Snapshot | null) => ({
  live: s?.monitorLive === true && s.powered && Boolean(s.display),
  text: s?.display ?? '',
});

/** The room's hour, and the Ethernet jacks' lights. */
interface Hour {
  hour: number;
  net: ReturnType<World['live']['leds']['step']>;
}

/** The network as the room shows it: the router's and the plan's tiers. */
const netOf = (s: Snapshot | null) => ({
  router: s ? Number(/\d+$/u.exec(s.net?.router?.id ?? '')?.[0] ?? 0) : 1,
  isp: Number(/\d+$/u.exec(s?.net?.isp?.id ?? '')?.[0] ?? 0),
});

/** How much of their light the lamps give now: they dim behind the menu's screens, and a frame that dims them draws. */
const lampsOn = ({ clock, stage }: World, dt: number): number => {
  const on = lampsStep(dt);
  if (clock.lamps !== on) {
    clock.lamps = on;
    stage.demand.ask();
  }
  return on;
};

/** The room's own frame, with the layout of the PC on its desk. */
const roomFrame = (w: World, s: Snapshot | null, { hour, net, dt }: Hour & { dt: number }): void => {
  w.held.room?.frame(
    {
      hour,
      screen: screenOf(s),
      ...netOf(s),
      t: w.clock.gt / 1000,
      air: w.clock.air / 1000,
      lamps: lampsOn(w, dt),
      tick: s?.baseTick ?? null,
      net,
    },
    dt,
  );
};

/** The room at its hour (real time at any game speed, held in a pause and at Low: `Clock.day`); the Ethernet jacks' lights as they stand (`LinkLeds.step`). */
export const roomStep = (w: World, { s, dt, g }: Step): Hour => {
  const hour = dayStep(w.clock, g, dt * Math.min(1, speed.peek()));
  const net = w.live.leds.step(s, dt * worldPace(speed.peek()));
  atDesk(w.held, () => {
    roomFrame(w, s, { hour, net, dt });
  });
  if (w.held.machine && w.held.room) {
    showKey(w.held.machine, keyInAir(w.held.room));
  }
  return { hour, net };
};
