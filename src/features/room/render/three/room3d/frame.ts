/* oxlint-disable import/max-dependencies -- the room's frame sets every lamp, each in its own module */
// The room's frame: the keys' letters, the hour's sky and sun, the window's light, the evening's lamps, the screen, the router and the ISP's
// port, and the tea's steam.
import { RACK_BARS, RACK_LAMP_LIGHT, WALL_LAMP_LIGHT } from '../backwall/lamplit';
import { STRIP_STAND_IN } from '../furniture/strips';
import { PAPER_DAY } from '../furniture/washi';
import { M } from '../outside/plan';
import { steam } from '../props3d';
import { daylight } from '../roomplan';
import {
  DESK_LM,
  DOWNLIGHT_LM,
  LANTERN_LM,
  PICTURE_LM,
  SCONCE_LM,
  STRIP_NITS,
  RACK_LAMP_LM,
  WALL_LM,
  lumens,
  nits,
  smooth,
} from './consts';
import { deviceStep } from './devicestep';
import { mailStep } from './keys';
import { skyStep, windowLight } from './sky';
import type { RoomFrame, RoomParts } from './types';

/** The daylight through the lanterns' paper at noon (`PAPER_DAY`): pale paper, well under the bloom's threshold. */
const PAPER_DAY_K = 0.24;
/**
 * The downlight by day, as a share of its evening light: the machine and the desk keep a warm light (with the light out the case was a cold grey
 * shape against the window).
 */
const DOWNLIGHT_DAY = 0.5;
/** The cyan LED strips' share of their old light: the north star's room is warm, with no cyan wash on its floor and walls. */
const LED_K = 0.08;

/** The evening's three steps, each 0 to 1: the floor lantern and the shelves' strips at dusk, the bed's LED strips, the bedside lantern. */
interface Evening {
  dusk: number;
  led: number;
  bedside: number;
}

/** At dusk the floor lantern and the shelves' strips; capped strips light the books as a line light of their own (`stripLit`). */
function duskLamps(room: RoomParts, dusk: number, on: number): void {
  room.floorLight.intensity = dusk * lumens(LANTERN_LM);
  room.floorLamp.shade.emissiveIntensity = dusk * 1.1;
  room.floorLamp.glow.emissiveIntensity = dusk * 4;
  for (const l of room.strips.lights) {
    l.intensity = dusk * nits(STRIP_NITS);
  }
  const [strip] = room.strips.lights;
  if (strip) {
    STRIP_STAND_IN.colour.value.copy(strip.color).multiplyScalar(strip.visible ? 0 : strip.intensity);
  }
  room.strips.glow.emissiveIntensity = dusk * 1.6;
  // (the downlight is the desk's overhead cozy light: it comes to full with the evening, as the lanterns do; by day it is `DOWNLIGHT_DAY` of
  // itself, a soft warm light on the desk, well under the window's)
  const down = DOWNLIGHT_DAY * on + (1 - DOWNLIGHT_DAY) * dusk,
    { light, glow } = room.downlight;
  light.intensity = down * lumens(DOWNLIGHT_LM, light.angle);
  glow.emissiveIntensity = down * 1.6;
}

/** The part of the wall lamp's light that comes back from the wall and the panel to the rack's rear, over a bare bulb's. */
const WALL_LAMP_K = 5;
/** The light of a metre of the rack's light bars (`RACK_BARS`), lumens. */
const BARS_LM_M = 2200;
/** As night falls the bedside lantern (a warm pool round the bed, its bulb glowing through the paper), the picture light and the door's sconce. */
function nightLamps(room: RoomParts, bedside: number): void {
  room.bedLight.intensity = bedside * lumens(LANTERN_LM);
  const pl = room.picture.light;
  pl.intensity = bedside * nits(PICTURE_LM / ((Math.PI * pl.width * pl.height) / (M * M)));
  room.picture.glow.emissiveIntensity = bedside * 1.6;
  const wl = room.wallLamp.light;
  wl.intensity = bedside * nits(WALL_LM / ((Math.PI * wl.width * wl.height) / (M * M)));
  room.wallLamp.glow.emissiveIntensity = bedside * 1.6;
  WALL_LAMP_LIGHT.value.copy(wl.color).multiplyScalar(bedside * WALL_LAMP_K * lumens(WALL_LM));
  const rl = room.rackLamp.light;
  rl.intensity = bedside * lumens(RACK_LAMP_LM, rl.angle);
  room.rackLamp.glow.emissiveIntensity = bedside * 1.6;
  RACK_LAMP_LIGHT.value.copy(rl.color).multiplyScalar(rl.intensity);
  RACK_BARS.light.value.copy(RACK_BARS.glow.emissive).multiplyScalar((bedside * lumens(BARS_LM_M)) / M);
  RACK_BARS.glow.emissiveIntensity = bedside * 1.4;
  room.sconce.up.intensity = bedside * lumens(SCONCE_LM, room.sconce.up.angle);
  room.sconce.down.intensity = bedside * lumens(SCONCE_LM, room.sconce.down.angle);
  room.sconce.glow.emissiveIntensity = bedside * 2;
  room.shade.emissiveIntensity = bedside * 1.1;
  room.bulbGlow.emissiveIntensity = bedside * 4;
}

/**
 * The lamps' evening at an hour (0 to 1), by the clock and not by the daylight (the north star: every lamp is on at 18:40 in the gold hour's
 * full light, and off at 06:45 in the dawn's weaker light). On from 17:20, all by 18:30; off from 05:00, all by 06:10.
 */
const eveningAt = (hour: number): number => (hour < 12 ? 1 - smooth(5, 6.1, hour) : smooth(17.3, 18.5, hour));

/**
 * The evening comes on in three steps: first the floor lantern, the downlight and the shelves' strips; then the
 * bed's cyan LED strips (the floor round the bed, the wall over the headboard, the desk's underside), a quiet accent (`LED_K`); last the
 * bedside lantern, the picture light and the door's sconce.
 */
function eveningLamps(room: RoomParts, hour: number, on: number): Evening {
  const evening = eveningAt(hour),
    ramp = (a: number, b: number): number => Math.min(1, Math.max(0, (evening - a) / (b - a)));
  const dusk = ramp(0, 0.45) * on,
    led = ramp(0.3, 0.8) * on,
    bedside = ramp(0.45, 1) * on;
  duskLamps(room, dusk, on);
  nightLamps(room, bedside);
  room.ledGlow.emissiveIntensity = led * 3 * LED_K;
  room.ledUnder.intensity = led * 6 * LED_K;
  room.ledHalo.intensity = led * 10 * LED_K;
  room.deskLed.intensity = led * 18 * LED_K;
  return { dusk, led, bedside };
}

/** The room at frame `f`, `dt` seconds after the last. */
export function frameRoom(room: RoomParts, f: RoomFrame, dt: number): void {
  mailStep(room, f.t, dt);
  const day = daylight(f.hour),
    hour = { hour: f.hour, day, night: 1 - day };
  const air = f.air ?? f.t;
  room.outside.frame(f.hour, air);
  skyStep(room, hour);
  windowLight(room, hour);
  PAPER_DAY.value = PAPER_DAY_K * day;
  const on = f.lamps ?? 1;
  // (the desk lamp is as bright by day as by night: the camera does not adapt)
  room.lampLight.intensity = lumens(DESK_LM, room.lampLight.angle) * on;
  for (const { mat, full } of room.lamp.glow) {
    mat.emissiveIntensity = full * on;
  }
  const { dusk, led, bedside } = eveningLamps(room, f.hour, on);
  room.lightKey = `${room.sunKey >> 1}|${Math.round(bedside * 4)}|${Math.round(led * 4)}|${Math.round(dusk * 4)}|${on < 1 ? on : ''}|${room.choice.live.size}`;
  deviceStep(room, f, dt);
  steam(room.cup, air);
}
