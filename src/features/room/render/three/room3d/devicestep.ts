// The desk's machines at a frame: the monitor with its light, and the network: the router and the ISP's port (`netStep`). The router settles on its
// place as it comes (`arriveStep`).
import { M } from '../outside/plan';
import { arriveStep } from './arrive';
import { BIAS_LM, SCREEN_NITS, nits } from './consts';
import { netStep } from './netstep';
import type { RoomFrame, RoomParts } from './types';

/** The screen's glow and the monitor's bias light. */
function screenLights(room: RoomParts): void {
  room.screenLight.intensity = nits(SCREEN_NITS);
  const { bias } = room.monitor;
  bias.intensity = nits(BIAS_LM / ((Math.PI * bias.width * bias.height) / (M * M)));
}

export function deviceStep(room: RoomParts, f: RoomFrame, dt: number): void {
  screenLights(room);
  room.monitor.set(f.screen);
  netStep(room, f, arriveStep(room, f, dt));
}
