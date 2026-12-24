// The city's light at an hour (`view.ts`): the sky's colours, the sun, the haze and the mist, the lamps and the lit windows.
/* oxlint-disable import/max-dependencies -- the hour sets a value in each part of the city */
import { Color, Vector3 } from 'three';
import type * as threeTypes from 'three';
import type * as carMaterialTypes from './carMaterial';
import type * as hazeTypes from './haze';
import { hourOf, lightsAt, smooth } from './hourof';
import type * as hourofTypes from './hourof';
import type * as kitTypes from './kit';
import type * as lamplightTypes from './lamplight';
import type * as leafTypes from './leaf';
import type * as lowfacadeTypes from './lowfacade';
import { EARTH_SHADOW, moonDir } from './sky';
import type * as skyTypes from './sky';
import type * as steamTypes from './steam';
import { SHADOW_AT } from './sunway';
import type * as facadeTypes from './towers/facade';

/** The city's light in the low sky and the haze at night (linear), the haze's density (per m) by day and at night, its fall with height (per m), the share of the sky overhead in its colour. */
const CITY_GLOW = new Color(0.015, 0.042, 0.13),
  HAZE_DAY = 3.4e-4,
  HAZE_NIGHT = 9e-4,
  HAZE_FALL = 1 / 320,
  HAZE_TOP = 0.08;
/** The low mist at night (`haze.ts`): its colour, lit from below by the streets (linear), and its density at the street (per m). */
const MIST = new Color(0.075, 0.042, 0.02),
  MIST_DENSITY = 9e-4;
/** The moon's light at full night, which makes the walls blue shapes the eye can read (the night's north star, `hourof.ts`). */
const MOON = 0.15,
  MOON_SKY = new Color(0x5a_6f_a8),
  MOON_LAND = new Color(0x1c_1e_26);
const STEAM_LOW = new Color(0.2, 0.125, 0.1),
  BOUNCE_LATE = new Color(1, 0.62, 0.36);
/**
 * The sun's light at noon. The window is the picture and the eye keeps its range (`DAY_HIGH`, the board's `world/consts.ts`): the sunlit
 * walls are the brightest thing in it. A low sun meets the walls it faces nearly square on, so it is a little weaker (`SUN_LOW_K` of it
 * off): the gold walls keep their own colours and do not burn out to one pale gold.
 */
const SUN_K = 9,
  SUN_LOW_K = 0.3,
  SKY_SUN_LOW = 0.6;
/** The share of the sky's own light (its cube) that falls on the town: a wall in shade stays dark next to a sunlit one. */
const SKY_FILL = 0.25,
  NIGHT_FILL = 0.3;
/**
 * What the sunlit streets and walls throw back on the walls in the sun's shade (a share of the sun's light at noon), a little more late in
 * the day. It comes from where the sun's light lands: opposite the sun, from below (`BOUNCE_UP`). It is warm, so a wall in shade is not one
 * flat blue.
 */
const BOUNCE = 0.3,
  BOUNCE_MORE = 0.1,
  BOUNCE_UP = 0.22;
/**
 * The low sun's hours: the sky's light from above on the walls in shade (a cool grey against the gold ones), and the share of the sky
 * overhead in the haze's colour, which is gold only toward the sun.
 */
const GOLD_SKY = new Color(0.32, 0.42, 0.72),
  GOLD_HAZE = 0.3;
/**
 * The sunlit streets' and roofs' light from below, on the walls and under what hangs over (the light of the hemisphere under the horizon,
 * at noon; a wall takes half of it). With the sky's blue from above it makes a wall in shade a soft neutral, a fifth to a seventh of a
 * sunlit one, as a clear day has it.
 */
const LAND = 1.05,
  LAND_COL = new Color(1, 0.88, 0.74);
/** The haze toward a low sun: the rose over the ember, so the far towers fade rose in front of the fire on the horizon. How bright it is against the ember hour's bands. */
const DUSK_ROSE = new Color(0.56, 0.2, 0.25),
  DUSK_HAZE = 0.6;
/**
 * The picture's grade (`quad.ts`): the light under which its darks go deeper, by day and at night (linear, the city's own units: a sunlit
 * pale wall is about 1, one in shade 0.15; at night a wall under the moon is 0.01), and by what power. The fill out here is flat (no
 * light is traced from wall to wall), so a wall in shade comes out a middle grey; a graded shot has it a dark shape.
 */
const TOE_DAY = 0.5,
  TOE_NIGHT = 0.02,
  TOE_K = 0.35;
/** How much of the soft glow round the lights (`glow.ts`) the picture takes at night. */
const GLOW = 2.7;
/** How far the room's picture in the glass (`mirror.ts`) is lifted at full night: the room is far darker than the screen's exposure shows it. From what share of the night's lights it starts. */
const MIRROR = 65,
  MIRROR_FROM = 0.55;
/** The haze's uniforms as they stand before the first hour is set. */
export const hazeStart = (): hazeTypes.HazeUniforms => ({
  hzCol: { value: new Color() },
  hzSun: { value: new Color() },
  hzDir: { value: new Vector3(0, 1, 0) },
  hzDensity: { value: HAZE_DAY },
  hzFall: { value: HAZE_FALL },
  hzMist: { value: new Color() },
  hzMistD: { value: 0 },
  hzTime: { value: 0 },
});

/** What an hour's light is set on. `off`: the `?debug` layers that are off. */
export interface LightRig {
  sky: skyTypes.SkyUniforms;
  scene: threeTypes.Scene;
  sun: threeTypes.DirectionalLight;
  bounce: threeTypes.DirectionalLight;
  moon: threeTypes.HemisphereLight;
  haze: hazeTypes.HazeUniforms;
  leaf: leafTypes.LeafUniforms;
  facade: facadeTypes.FacadeUniforms;
  steam: steamTypes.SteamUniforms;
  lamps: readonly threeTypes.PointLight[];
  lowLamps: lowfacadeTypes.LowLamps | null;
  kit: kitTypes.Kit;
  carLight: carMaterialTypes.CarLight;
  lampLight: lamplightTypes.LampUniforms;
  off: ReadonlySet<string>;
}

/** The strengths the window's quad takes at an hour: its glow, and the room in its glass. */
export interface Glass {
  glowK: number;
  mirrorAt: number;
  toe: readonly [at: number, k: number];
}

type Hour = hourofTypes.Hour;

function setSky(u: skyTypes.SkyUniforms, hour: number, h: Hour): void {
  u.top.value.copy(h.top);
  u.hor.value.copy(h.hor);
  u.mid.value.copy(h.mid);
  u.sunDir.value.set(h.sky[0], h.sky[1], h.sky[2]);
  u.moonDir.value.copy(moonDir(hour));
  u.night.value = h.night;
  u.clouds.value = h.clouds;
  u.dusk.value = h.dusk;
  u.duskK.value = h.duskK;
  // (a low sun's glow in the sky is held: at its full light the whole low sky burns to one pale cream and the blue over it is lost)
  u.sunCol.value.copy(h.sunCol).multiplyScalar(h.day * (1 - SKY_SUN_LOW * h.low));
}

function setSunLights(rig: LightRig, hour: number, h: Hour): void {
  const { sun, bounce } = rig;
  sun.color.copy(h.sunCol);
  // (the gold hour and the dawn are bright, not dim)
  sun.intensity = SUN_K * h.up * (1 - SUN_LOW_K * h.gold);
  sun.position.set(h.sd[0], h.sd[1], h.sd[2]).multiplyScalar(1600).add(SHADOW_AT);
  // what the sunlit streets and walls throw back on the walls in the sun's shade, from opposite the sun: warm, and more late in the day.
  // It stays a small share of the sun's light: a wall in shade is the sky's blue with this warmth in it, far under a sunlit one
  const late = smooth(14.5, 16.5, hour) * (1 - smooth(18.5, 20, hour)),
    flat = Math.max(Math.hypot(h.sd[0], h.sd[2]), 1e-3);
  bounce.position.set(-h.sd[0] / flat, BOUNCE_UP, -h.sd[2] / flat).multiplyScalar(300);
  bounce.color.set(0xff_e6_c8).lerp(BOUNCE_LATE, late);
  bounce.intensity = (BOUNCE + BOUNCE_MORE * late) * h.day * h.up;
  // one light for what comes from above and from below without a shadow: the moon's blue at night, the sunlit land's warm light by day
  const land = LAND * h.day * h.up * (0.3 + 0.7 * smooth(0.05, 0.7, h.sd[1]));
  rig.moon.intensity = 1;
  rig.moon.color
    .copy(MOON_SKY)
    .multiplyScalar(MOON * h.night)
    .add(new Color().copy(GOLD_SKY).multiplyScalar(h.low * h.day * h.up));
  rig.moon.groundColor
    .copy(MOON_LAND)
    .multiplyScalar(MOON * h.night)
    .add(new Color().copy(LAND_COL).multiply(h.sunCol).multiplyScalar(land));
  // (the sky's light on the walls, under the sky's own level: a wall in shade stays well under a sunlit one, so the town has a light side;
  // less again while the sun is low, when the sky is its glow and would wash the shade out)
  rig.scene.environmentIntensity = SKY_FILL * (1 - 0.6 * h.low * h.day) + NIGHT_FILL * h.night;
}

/**
 * The haze: the horizon's colour by day (at the warm hour the sky's own low down, the view's way), the sun's light in it toward the sun, the
 * city's glow at night, the low mist lit by the streets as the lamps come on.
 */
function setHaze(rig: LightRig, h: Hour): void {
  const { sky: u, haze: hz } = rig,
    { sky: sd, hor, sunCol } = h;
  const side = 0.5 - (0.5 * sd[2]) / Math.max(Math.hypot(sd[0], sd[2]), 1e-3);
  const warm = new Color()
    .copy(EARTH_SHADOW)
    .lerp(DUSK_ROSE, side * side)
    .multiplyScalar(h.duskK * DUSK_HAZE);
  u.glow.value.copy(CITY_GLOW).multiplyScalar(h.night);
  // (the air's own colour is the horizon's, a little toward the sky's overhead: a far tower fades into the sky behind it, as in real air)
  // while the sun is low the horizon is its glow, far over the air's own light: the haze takes less of it, so the town keeps its light and shade
  // (from the first light on: the dawn's air at 06:15 is not a bright pink milk over the town)
  const low = h.low * smooth(0, 0.3, h.day);
  hz.hzCol.value
    .copy(hor)
    .lerp(u.top.value, HAZE_TOP + GOLD_HAZE * low)
    .multiplyScalar(0.95 - 0.55 * low)
    .lerp(warm, h.dusk)
    .add(u.glow.value);
  hz.hzSun.value.copy(sunCol).multiplyScalar(0.45 * h.day * h.up);
  hz.hzDir.value.set(sd[0], sd[1], sd[2]);
  hz.hzDensity.value = HAZE_DAY + (HAZE_NIGHT - HAZE_DAY) * h.night;
  const mist = smooth(0.35, 1, h.gone);
  hz.hzMist.value.copy(MIST);
  hz.hzMistD.value = MIST_DENSITY * mist;
  u.mist.value.copy(MIST).multiplyScalar(mist);
  u.ground.value.copy(hor).lerp(new Color(0x4a_52_42), 0.55).multiplyScalar(0.45).lerp(hz.hzCol.value, h.dusk);
}

/** The lamps, the cars' lights and the windows, `lights` on (0 to 1). */
function setLamps(rig: LightRig, h: Hour, lights: number): void {
  for (const l of rig.lamps) {
    l.intensity = 70 * lights;
  }
  if (rig.lowLamps) {
    rig.lowLamps.k.value = 70 * lights;
  }
  for (const n of rig.kit.night) {
    n.mat.emissiveIntensity = n.k * lights;
  }
  const { facade } = rig;
  facade.night.value = lights;
  facade.sun.value.set(h.sd[0], h.sd[1], h.sd[2]);
  facade.sunCol.value.copy(h.sunCol).multiplyScalar(h.day * h.up);
  facade.hor.value.copy(h.hor).lerp(rig.haze.hzCol.value, h.dusk);
}

/** The roofs' steam: the haze's colour with the sun on it, at night the mist's, warm low down from the streets. */
function setSteam({ steam, haze }: LightRig, h: Hour, lights: number): void {
  steam.stCol.value
    .copy(haze.hzCol.value)
    .multiplyScalar(1.2)
    .add(new Color().copy(h.sunCol).multiplyScalar(0.3 * h.day * h.up))
    .lerp(new Color().copy(MIST).multiplyScalar(1.5), lights);
  steam.stLow.value.copy(steam.stCol.value).multiplyScalar(0.72).lerp(STEAM_LOW, lights);
}

/** Set the hour's sky and light on the rig. */
export function lightHour(rig: LightRig, hour: number): Glass {
  const h = hourOf(hour);
  setSky(rig.sky, hour, h);
  setSunLights(rig, hour, h);
  setHaze(rig, h);
  rig.leaf.glow.value.copy(h.sunCol).multiplyScalar(rig.sun.intensity * 0.22);
  // the lamps, the cars' lights and the windows come on as the sky darkens; the room shows in the glass only once the daylight has gone
  const lights = rig.off.has('lights') ? 0 : lightsAt(hour);
  setLamps(rig, h, lights);
  setSteam(rig, h, lights);
  rig.leaf.night.value = lights;
  rig.carLight.night.value = lights;
  rig.lampLight.lampNight.value = lights;
  return {
    glowK: rig.off.has('glow') ? 0 : GLOW * lights * lights,
    mirrorAt: rig.off.has('mirror') ? 0 : MIRROR * smooth(MIRROR_FROM, 1, h.gone),
    toe: [TOE_NIGHT + (TOE_DAY - TOE_NIGHT) * smooth(0.1, 0.6, h.day), rig.off.has('grade') ? 0 : TOE_K],
  };
}
