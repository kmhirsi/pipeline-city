// The city's light at an hour (`view.ts`): the sky's colours, the sun, the haze and the mist, the lamps and the lit windows.
/* oxlint-disable import/max-dependencies -- the hour sets a value in each part of the city */
import { Color, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { skyAt } from '../../shell/room';
import { daylight, sunDir } from '../roomplan';
import type * as carMaterialTypes from './carMaterial';
import type * as hazeTypes from './haze';
import type * as kitTypes from './kit';
import type * as lamplightTypes from './lamplight';
import type * as leafTypes from './leaf';
import type * as lowfacadeTypes from './lowfacade';
import { GRID } from './plan';
import { EARTH_SHADOW, moonDir } from './sky';
import type * as skyTypes from './sky';
import type * as steamTypes from './steam';
import type * as facadeTypes from './towers/facade';

/** Where the sun's shadow looks (`SHADOW_HALF` round it, `citybuild.ts`). */
export const SHADOW_AT = new Vector3(GRID.av0, 0, -380);

/*
 * The night out here is the owner's north star (2026-12-23, `light.md` "The north star"): a deep blue sky that is never black, the towers
 * blue shapes against it that the eye can read, and their warm windows the picture. So the night sky, the haze and the moon's light are set
 * for that look, well over what a real night gives next to the room's lamps (which stay in real units).
 */
/** The city's light in the low sky and the haze at night (linear), the haze's density (per m) by day and at night, its fall with height (per m), the share of the sky overhead in its colour. */
const CITY_GLOW = new Color(0.004, 0.007, 0.018),
  HAZE_DAY = 2e-4,
  HAZE_NIGHT = 2.4e-4,
  HAZE_FALL = 1 / 320,
  HAZE_TOP = 0.3;
/** The low mist at night (`haze.ts`): its colour, lit from below by the streets (linear), and its density at the street (per m). */
const MIST = new Color(0.012, 0.0095, 0.009),
  MIST_DENSITY = 4e-4;
/** The sky at full night (linear) overhead and low down: a deep blue. The moon's light at full night, which makes the walls blue shapes. */
const NIGHT_TOP = new Color(0.005, 0.011, 0.042),
  NIGHT_HOR = new Color(0.013, 0.026, 0.09),
  MOON = 0.3;
/** The sun's light: gold while it is low (the gold hour), a soft peach in the morning, red only as it meets the horizon. */
const SUN_HIGH = new Color(1, 0.8, 0.55),
  SUN_GOLD = new Color(1, 0.5, 0.16),
  SUN_DAWN = new Color(1, 0.55, 0.3),
  SUN_LOW = new Color(1, 0.2, 0.045),
  STEAM_LOW = new Color(0.2, 0.125, 0.1),
  BOUNCE_LATE = new Color(1, 0.5, 0.24);
/**
 * The sun's light at noon. The window is the picture and the eye keeps its range (`DAY_HIGH`, the board's `world/consts.ts`): the sunlit
 * walls are the brightest thing in it, well over the blue overhead, as the north star has them (cream walls at L .75 under a sky of L .25).
 */
const SUN_K = 10;
/**
 * The day sky's light over the table's colours (`skyAt`). The tone mapping takes the colour out of a bright thing: a pale horizon on the
 * screen is a strong blue at twice the white, and a deep blue overhead is a darker strong blue (north star: L .66 low down, L .23 up).
 */
const SKY_K = 2.2,
  SKY_FILL = 0.6;
/** The haze toward a low sun: the rose over the ember, so the far towers fade rose in front of the fire on the horizon. */
const DUSK_ROSE = new Color(0.56, 0.2, 0.25);

const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The ember hour's share of the sky at an hour (the bands of `sky.ts`), their brightness as the light goes, how bright the haze is against
 * them. It is short and it is the sun's setting and rising only (the sun is under the horizon from about 20:15 to 06:15): at 18:40 the sun is
 * still up and the sky is gold, at 06:45 it is up again and the sky is pastel.
 */
const duskShare = (h: number): number =>
  Math.max(smooth(19.3, 20.1, h) * (1 - smooth(20.4, 21.2, h)), smooth(4.9, 5.5, h) * (1 - smooth(5.7, 6.3, h)));
const duskLight = (h: number): number => 1 - 0.7 * smooth(20, 21, h) - 0.65 * (1 - smooth(4.9, 5.8, h));
const DUSK_HAZE = 0.6;
/**
 * The city's lights at an hour (0 to 1): they come on as the sun sets, from 19:00 to 20:20, and go off before the sun is up (none at 06:45,
 * none at 18:40). Each building has its own time in the ramp (`towers/shaderWall.ts`), so they come on one by one.
 */
const lightsAt = (h: number): number => (h < 12 ? 1 - smooth(5, 6.2, h) : smooth(19, 20.3, h));
/** How much of the soft glow round the lights (`glow.ts`) the picture takes at night. */
const GLOW = 0.2;
/** How far the room's picture in the glass (`mirror.ts`) is lifted at full night: the room is far darker than the screen's exposure shows it. From what share of the night's lights it starts. */
const MIRROR = 65,
  MIRROR_FROM = 0.55;
/**
 * How far west the sun out here stands of the room's at the same hour (radians). The room's own, nearly behind the window through the
 * afternoon, would light the faces the window sees head on, flat. Turned, it rakes them, one face bright and one in shade, the shadows
 * lie across the streets. The sky shows the sun there all day (`sunInSky`): the gold hour's glow is ahead and to the left.
 */
const SUN_TURN = 0.7;
type Dir = [number, number, number];
const turned = (hour: number, turn: number): Dir => {
  const [x, y, z] = sunDir(hour),
    c = Math.cos(turn),
    s = Math.sin(turn);
  return [x * c - z * s, y, x * s + z * c];
};
const sunInSky = (hour: number): Dir => turned(hour, SUN_TURN);
/**
 * The sun's light on the town is the picture's, not the sky's own. Late in the day (`SUN_TURN_LATE`, eased in from 13:00 to 18:30) it comes
 * from the left, level with the glass: at the gold hour it lights the roofs and the faces that look left, and leaves the faces the window
 * sees in a warm shade, as the north star's sunset has it. Near the horizon it is lifted (`SUN_LIFT`): a sun 6 degrees up would leave all
 * but the tallest towers in each other's shadow, and the dawn would have no light side.
 */
const SUN_TURN_LATE = 0.15,
  SUN_LIFT = 0.14;
export const sunOutside = (hour: number): Dir => {
  const [x, y, z] = turned(hour, SUN_TURN + (SUN_TURN_LATE - SUN_TURN) * smooth(13, 18.5, hour)),
    lift = y + SUN_LIFT * smooth(0, 0.08, y) * (1 - smooth(0.15, 0.45, y)),
    k = Math.sqrt((1 - lift * lift) / Math.max(1 - y * y, 1e-6));
  return [x * k, lift, z * k];
};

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
}

/** An hour's numbers, and the colours of the horizon and the sun. `sd`: the sun's light on the town; `sky`: the sun as the sky shows it. */
interface Hour {
  day: number;
  night: number;
  sd: Dir;
  sky: Dir;
  dusk: number;
  duskK: number;
  gone: number;
  up: number;
  hor: Color;
  sunCol: Color;
}

function hourOf(hour: number): Hour {
  const day = daylight(hour),
    night = 1 - day,
    sd = sunOutside(hour),
    sky = sunInSky(hour);
  const dark = smooth(0.6, 1, night),
    gone = Math.min(1, Math.max(0, 1.25 - day * 1.6));
  const hor = new Color(skyAt(hour).hor).multiplyScalar(SKY_K).lerp(NIGHT_HOR, dark);
  // the sun's light: a warm white overhead, gold low down (a softer peach in the morning), red only at the horizon; gone under it
  const gold = 1 - smooth(0.25, 0.62, sky[1]),
    red = 1 - smooth(-0.02, 0.1, sky[1]),
    up = smooth(-0.03, 0.12, sky[1]);
  const sunCol = new Color()
    .copy(SUN_HIGH)
    .lerp(hour < 12 ? SUN_DAWN : SUN_GOLD, gold)
    .lerp(SUN_LOW, red * 0.8);
  return { day, night, sd, sky, dusk: duskShare(hour), duskK: duskLight(hour), gone, up, hor, sunCol };
}

function setSky(u: skyTypes.SkyUniforms, hour: number, h: Hour): void {
  const dark = smooth(0.6, 1, h.night);
  u.top.value.copy(new Color(skyAt(hour).top).multiplyScalar(SKY_K).lerp(NIGHT_TOP, dark));
  u.hor.value.copy(h.hor);
  u.sunDir.value.set(h.sky[0], h.sky[1], h.sky[2]);
  u.moonDir.value.copy(moonDir(hour));
  u.night.value = h.night;
  u.dusk.value = h.dusk;
  u.duskK.value = h.duskK;
  u.sunCol.value.copy(h.sunCol).multiplyScalar(h.day);
}

function setSunLights(rig: LightRig, hour: number, h: Hour): void {
  const { sun, bounce } = rig;
  sun.color.copy(h.sunCol);
  // (a low sun lights the walls it faces as a high one does: the gold hour and the dawn are bright, not dim)
  sun.intensity = SUN_K * h.up;
  sun.position.set(h.sd[0], h.sd[1], h.sd[2]).multiplyScalar(1600).add(SHADOW_AT);
  // what the sun's side of the city throws back on the walls in its shade: the window sees those all the late afternoon, so more, and warm
  const late = smooth(14.5, 16.5, hour) * (1 - smooth(18.5, 20, hour));
  bounce.color.set(0xff_f1_e2).lerp(BOUNCE_LATE, late);
  bounce.intensity = (0.8 + 0.9 * late) * h.day * h.up;
  rig.moon.intensity = MOON * h.night;
  // (the sky's light on the walls, under the sky's own level: a wall in shade stays well under a sunlit one, so the town has a light side;
  // less again while the sun is low, when the sky is its glow and would wash the shade out)
  const low = 1 - smooth(0.14, 0.62, h.sky[1]);
  rig.scene.environmentIntensity = SKY_FILL * (1 - 0.6 * low * h.day) + (1 - SKY_FILL) * h.night;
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
  // (the air's own colour is between the horizon's and the sky's overhead: a far tower is bluer than the sky behind it, not one with it)
  // while the sun is low the horizon is its glow, far over the air's own light: the haze takes less of it, so the town keeps its light and shade
  const low = 1 - smooth(0.14, 0.62, sd[1]);
  hz.hzCol.value
    .copy(hor)
    .lerp(u.top.value, HAZE_TOP)
    .multiplyScalar(0.95 - 0.4 * low * h.day)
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
  };
}
