// The room's lights: their groups for the bake's mix, the casters, the lights by name, the baked bounce's mix and the sun's aim.
import { Color } from 'three';
import { keyFrames } from '@/core/render/three/lightmapmix';
import { shadeByDesk, shadeByWall, standInStrip } from '@/core/render/three/roomshade';
import { bounceLift } from '../roomlights';
import { DESK_D, DESK_TOP, PIER, WALL_T, WINDOW, sunDir } from '../roomplan';
import { GLASS_Z, SKY_K, SUN_D, SUN_HOURS } from './consts';
import type { Light, LightId, PointLight, RoomParts, SpotLight, WebGLRenderer } from './types';

/** A light group of the bake. `whole`: the bake holds all of its light, the direct too, and it is never live. */
export interface LightGroup {
  id: string;
  lights: Light[];
  whole?: boolean;
}

/**
 * The baked bounce's light groups: the lights the room scales by one value (a switch, a step of the evening). `tools/bake/` bakes each at
 * its lights' full power, and the mix scales it by its first light's intensity over the one baked.
 */
export function lightGroups(room: RoomParts): LightGroup[] {
  return [
    { id: 'desk', lights: [room.lampLight] },
    { id: 'downlight', lights: [room.downlight.light] },
    { id: 'floor', lights: [room.floorLight] },
    { id: 'bedside', lights: [room.bedLight] },
    { id: 'strips', lights: room.strips.lights },
    { id: 'picture', lights: [room.picture.light] },
    { id: 'wall', lights: [room.wallLamp.light, room.rackLamp.light], whole: true },
    { id: 'sconce', lights: [room.sconce.up, room.sconce.down] },
    { id: 'led', lights: [room.ledUnder, room.ledHalo, room.deskLed] },
    { id: 'screen', lights: [room.screenLight, room.monitor.bias] },
  ];
}

/** The lights that cast shadows, in `SHADOW_LEVELS`' order. */
export function castersOf(room: RoomParts): (SpotLight | PointLight)[] {
  return [room.key, room.sun, room.lampLight, room.bedLight, room.floorLight, room.downlight.light];
}

/** The room's lights by their name in `LIGHT_ORDER` (roomlights.ts). */
const LIGHTS: Record<LightId, (room: RoomParts) => Light[]> = {
  key: (room) => [room.key],
  sun: (room) => [room.sun],
  downlight: (room) => [room.downlight.light],
  desk: (room) => [room.lampLight],
  floor: (room) => [room.floorLight],
  bedside: (room) => [room.bedLight],
  sconce: (room) => [room.sconce.up, room.sconce.down],
  screen: (room) => [room.screenLight],
  deskLed: (room) => [room.deskLed],
  picture: (room) => [room.picture.light],
  ledHalo: (room) => [room.ledHalo],
  ledUnder: (room) => [room.ledUnder],
  bias: (room) => [room.monitor.bias],
  strips: (room) => room.strips.lights,
  // (the machine's: `Machine3D.setLights`)
  case: () => [],
  spill: () => [],
};

/** The room's lights by their name in `LIGHT_ORDER` (roomlights.ts). */
export const lightsOf = (room: RoomParts, id: LightId): Light[] => LIGHTS[id](room);

const STAND_IN = new Color();

/** The flats that shade the lights with no shadow map (this room's desk top, the back wall round its window), and the desk's strip while it is capped. */
function shadeFlats({ geo, deskLed: led }: RoomParts): void {
  shadeByDesk({ x0: geo.desk.x0, x1: geo.desk.x1, lo: 0, hi: DESK_D, y: -(geo.ys + DESK_TOP) });
  shadeByWall({ x0: WINDOW.x, x1: WINDOW.x + WINDOW.w, lo: -(WINDOW.y + WINDOW.h), hi: -WINDOW.y }, PIER, WALL_T);
  const { x, y, z } = led.position;
  standInStrip(
    { x0: x - led.width / 2, x1: x + led.width / 2, y, z },
    STAND_IN.copy(led.color).multiplyScalar(led.visible ? 0 : led.intensity * led.height),
  );
}

/** The light before a frame's draw: its shades, and the baked bounce for it as it stands, summed again only when it changes (`lightKey`). */
export function mixLight(room: RoomParts, renderer: WebGLRenderer): void {
  shadeFlats(room);
  const lm = room.lightmap;
  if (!lm || room.mixKey === room.lightKey) {
    return;
  }
  room.mixKey = room.lightKey;
  const levels = new Map<string, number | Color>(),
    direct = new Map<string, number>();
  // (a capped lamp's light is out of the scene, its level is not: its bounce stays, and the bake's direct light of its group stands in for
  // its pool; a bake without it lifts the bounce in its place, `CAPPED_BOUNCE`)
  for (const g of lightGroups(room)) {
    const level = g.lights[0]?.intensity ?? 0,
      capped = g.whole === true ? 0 : g.lights.filter((l) => !l.visible).length;
    if (capped && lm.hasDirect(g.id)) {
      levels.set(g.id, level);
      direct.set(g.id, level * (capped / g.lights.length));
    } else {
      levels.set(g.id, level * bounceLift(capped, g.lights.length));
    }
  }
  levels.set('sky', room.key.color.clone().multiplyScalar(room.skyK * SKY_K));
  levels.set('city', room.key.color.clone().multiplyScalar(room.cityK * SKY_K));
  for (const [h, w] of keyFrames(room.hour, SUN_HOURS)) {
    levels.set(`sun-${h}`, room.sun.color.clone().multiplyScalar(room.sunK * w));
  }
  lm.mix(renderer, levels, direct);
  room.grid?.mix(levels);
}

/**
 * The sun at an hour: a spot far out along its direction, aimed through the window's middle. Its shadow is drawn again when it moves; through
 * the night it stands still (`sunDir`), so the moon's shaft it gives keeps its map.
 */
export function aimSun(room: RoomParts, hour: number): void {
  const d = sunDir(hour),
    W = WINDOW,
    c = [W.x + W.w / 2, -(W.y + W.h / 2), GLASS_Z] as const,
    p = room.sun.position;
  const x = c[0] + d[0] * SUN_D,
    y = c[1] + d[1] * SUN_D,
    z = c[2] + d[2] * SUN_D;
  if (p.x === x && p.y === y && p.z === z) {
    return;
  }
  p.set(x, y, z);
  room.sun.target.position.set(c[0] - d[0] * 20_000, c[1] - d[1] * 20_000, c[2] - d[2] * 20_000);
  room.sun.shadow.needsUpdate = true;
}
