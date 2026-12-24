// An hour's numbers out here (`hour.ts` sets them on the city): how much day there is, where the sun stands, the sky's colours and the
// sun's, the ember hour's share, the city's lights. Pure.
import { Color } from 'three';
import { skyAt } from '../../shell/room';
import { daylight } from '../roomplan';
import { sunInSky, sunOutside } from './sunway';
import type * as sunwayTypes from './sunway';

/*
 * The night out here is the owner's north star (2026-12-23, `light.md` "The north star"): a deep blue sky that is never black, the towers
 * blue shapes against it that the eye can read, and their warm windows the picture. So the night sky is set for that look, well over what
 * a real night gives next to the room's lamps (which stay in real units).
 */
/** The sky at full night (linear) overhead, a little over the roofs and low down: a deep navy that darkens upward, not one flat blue. */
const NIGHT_TOP = new Color(0.0025, 0.0045, 0.015),
  NIGHT_MID = new Color(0.0065, 0.012, 0.038),
  NIGHT_HOR = new Color(0.011, 0.02, 0.064);
/** The sun's light: a white just warm when it is high, gold while it is low (the gold hour), a soft peach in the morning, red only as it meets the horizon. */
const SUN_HIGH = new Color(1, 0.91, 0.78),
  SUN_GOLD = new Color(1, 0.63, 0.3),
  SUN_DAWN = new Color(1, 0.64, 0.42),
  SUN_LOW = new Color(1, 0.2, 0.045);
/**
 * The day sky's light over the table's colours (`skyAt`). The tone mapping takes the colour out of a bright thing: a pale horizon on the
 * screen is a strong blue at twice the white, and a deep blue overhead is a darker strong blue.
 */
const SKY_K = 2.2;
/**
 * How pale the day's horizon is next to the table's colour while the sun is high (`PALE`), and how much brighter the air's white is than
 * that colour (`PALE_UP`, with its tint). A real horizon is the air's own bright white with a little blue in it, and the far town fades
 * into that; a strong blue down to the roofs is a painted backdrop, and a grey one is an overcast day. Overhead the blue stays whole.
 */
const PALE = 0.55,
  PALE_UP = 1.3,
  PALE_TINT = new Color(0.9, 0.97, 1.06);
/**
 * The low sun's hours (linear colours and their shares in the table's): a dusty blue overhead, a pale cream on the horizon and a soft
 * peach over it. The gold is the low air's toward the sun only (`sky.ts`): a sky that is one orange from side to side and up to the top
 * makes the town one orange too, and the picture has no cool colour against its warm one. The dawn's are a blue lilac and a pink.
 * The sky takes them only once the sun is low (`GOLD_FROM` to `GOLD_TO`, its height): at 17:30 it is 27 degrees up and the sky is blue.
 * The morning leaves them sooner (`DAWN_TO` to `DAWN_FROM`): by 08:30 the sky is the day's blue.
 */
const GOLD_TOP = new Color(0.2, 0.38, 0.9),
  GOLD_HOR = new Color(1.9, 1.1, 0.45),
  GOLD_MID = new Color(0.54, 0.68, 1.28),
  DAWN_TOP = new Color(0.2, 0.34, 0.9),
  DAWN_HOR = new Color(1.9, 1.2, 1.02),
  DAWN_MID = new Color(0.66, 0.62, 1.2),
  GOLD_BLUE = 0.95,
  GOLD_PALE = 0.8,
  GOLD_FULL = 1.35,
  GOLD_FROM = 0.5,
  GOLD_TO = 0.3,
  DAWN_FROM = 0.4,
  DAWN_TO = 0.15,
  DAWN_SHARE = 0.9;

export const smooth = (a: number, b: number, v: number): number => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The ember hour's share of the sky at an hour (the bands of `sky.ts`), their brightness as the light goes. It is short and it is the
 * sun's setting and rising only (the sun is under the horizon from about 20:15 to 06:15): at 18:40 the sun is still up and the sky is
 * gold, at 06:45 it is up again and the sky is pastel. It comes in over an hour from 19:00, so the gold sky goes to the ember by steps.
 */
const duskShare = (h: number): number =>
  Math.max(smooth(19, 20.1, h) * (1 - smooth(20.4, 21.2, h)), smooth(4.9, 5.5, h) * (1 - smooth(5.7, 6.5, h)));
const duskLight = (h: number): number => 1 - 0.7 * smooth(20, 21, h) - 0.65 * (1 - smooth(4.9, 5.8, h));
/**
 * The city's lights at an hour (0 to 1): they come on as the sun sets, from 19:00 to 20:20, and go off as the sun comes up (the last at
 * 06:40; none at 06:45, none at 18:40). Each building has its own time in the ramp (`towers/shaderWall.ts`), so they come on one by one.
 */
export const lightsAt = (h: number): number => (h < 12 ? 1 - smooth(5.2, 6.7, h) : smooth(19, 20.3, h));

/**
 * An hour's numbers, and the colours of the horizon and the sun. `sd`: the sun's light on the town; `sky`: the sun as the sky shows it;
 * `gold`: how low the sun is (0 high, 1 low); `low`: the same, later (1 only near the horizon); `up`: how far it is over the horizon;
 * `clouds`: their cover.
 */
export interface Hour {
  day: number;
  night: number;
  sd: sunwayTypes.Dir;
  sky: sunwayTypes.Dir;
  dusk: number;
  duskK: number;
  gone: number;
  gold: number;
  low: number;
  up: number;
  clouds: number;
  hor: Color;
  mid: Color;
  top: Color;
  sunCol: Color;
}

/**
 * The table's hour for the sky out here. The table turns warm from 15:30 on, for the room's light; a sky that is beige at 17:00, with the
 * sun 30 degrees up, is an overcast one. Out here the afternoon keeps its blue until the sun is low, then goes to the gold hour's colours.
 */
const skyHour = (h: number): number => (h > 15.5 && h < 18.7 ? 15.5 + 3.2 * smooth(17.3, 18.7, h) : h);

/**
 * The clouds' cover at an hour (0 to 1): the day's heaps thin out as the sun goes down, so the low sky shows between them, and come back
 * at night (`CLOUDS_NIGHT`), when the moon and the city light them.
 */
const CLOUDS = 0.75,
  CLOUDS_LOW = 0.33,
  CLOUDS_NIGHT = 0.2;

/** A colour with `k` of it taken toward the air's white at its own brightness, lifted (`PALE_UP`). */
const paled = (c: Color, k: number): Color => {
  const l = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * PALE_UP;
  return c.lerp(new Color().copy(PALE_TINT).multiplyScalar(l), k);
};

/** The hour's numbers. */
export function hourOf(hour: number): Hour {
  const day = daylight(hour),
    night = 1 - day,
    sd = sunOutside(hour),
    sky = sunInSky(hour);
  const dark = smooth(0.6, 1, night),
    gone = Math.min(1, Math.max(0, 1.25 - day * 1.6));
  const high = smooth(0.25, 0.62, sky[1]),
    gold = 1 - high,
    low = 1 - smooth(0.14, 0.62, sky[1]),
    red = 1 - smooth(-0.02, 0.1, sky[1]),
    am = hour < 12,
    // (the morning's first light is on the towers by 06:15: without it the dawn town is one flat shade)
    up = am ? smooth(-0.05, 0.08, sky[1]) : smooth(-0.03, 0.12, sky[1]);
  // the horizon's own colour (the air's white while the sun is high), the table's blue a little over it, the deep blue overhead
  const table = skyAt(skyHour(hour)),
    goldSky = 1 - smooth(am ? DAWN_TO : GOLD_TO, am ? DAWN_FROM : GOLD_FROM, sky[1]),
    // (the low sky is these colours while there is any day at all: the table's own low sky is one orange up to the top of the window)
    warm = Math.min(1, GOLD_FULL * goldSky * smooth(0, 0.45, day) * (1 - dark)) * (am ? DAWN_SHARE : 1);
  // (the band over the horizon goes all the way to its pale blue: with the table's orange in it the window's sky is one beige)
  const mid = new Color(table.hor).multiplyScalar(SKY_K).lerp(am ? DAWN_MID : GOLD_MID, warm),
    hor = paled(new Color(table.hor).multiplyScalar(SKY_K), PALE * high).lerp(
      am ? DAWN_HOR : GOLD_HOR,
      GOLD_PALE * warm,
    ),
    top = new Color(table.top).multiplyScalar(SKY_K).lerp(am ? DAWN_TOP : GOLD_TOP, GOLD_BLUE * warm);
  // the sun's light: a warm white overhead, gold low down (a softer peach in the morning), red only at the horizon; gone under it
  const sunCol = new Color()
    .copy(SUN_HIGH)
    .lerp(am ? SUN_DAWN : SUN_GOLD, gold)
    .lerp(SUN_LOW, red * (am ? 0.3 : 0.8));
  return {
    day,
    night,
    sd,
    sky,
    dusk: duskShare(hour),
    duskK: duskLight(hour),
    gone,
    gold,
    low,
    up,
    clouds: CLOUDS - CLOUDS_LOW * gold + CLOUDS_NIGHT * dark,
    hor: hor.lerp(NIGHT_HOR, dark),
    mid: mid.lerp(NIGHT_MID, dark),
    top: top.lerp(NIGHT_TOP, dark),
    sunCol,
  };
}
