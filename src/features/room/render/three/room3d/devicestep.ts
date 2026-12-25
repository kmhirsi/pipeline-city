// The desk's machines at a frame: the monitor (or its empty place) with its light, and the network: the router and the ISP's port (`netStep`). The
// monitor and the router settle on their places as they come (`arriveStep`).
import { M } from '../outside/plan';
import { arriveStep } from './arrive';
import { BIAS_LM, SCREEN_NITS, nits } from './consts';
import { netStep } from './netstep';
import type { RoomFrame, RoomParts } from './types';

/**
 * The screen's glow and the monitor's bias light, at `share` of their full light (both stay in the scene at 0 without a monitor: the count of lights
 * does not change).
 */
function screenLights(room: RoomParts, share: number): void {
  room.screenLight.intensity = share * nits(SCREEN_NITS);
  const { bias } = room.monitor;
  bias.intensity = share * nits(BIAS_LM / ((Math.PI * bias.width * bias.height) / (M * M)));
}

export function deviceStep(room: RoomParts, f: RoomFrame, dt: number): void {
  const shown = arriveStep(room, f, dt);
  screenLights(room, shown.screen);
  room.monitor.set(f.screen, shown.screen);
  room.monitor.root.visible = shown.monitor;
  room.monitorSpot.visible = !shown.monitor;
  netStep(room, f, shown);
}
