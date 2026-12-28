// What the Room power window says of the air: where the heat goes, what the room comes to, and which machines a hot room slows (SITE.md "The panel"). Pure.
import type { MachineSummary } from '@/worker/game/typesFleet';
import type { Snapshot } from '@/worker/game/types';
import { AMBIENT_C } from '../../board/sim/specs';
import { HOT_ROOM_C, TARGET_MAX_C, TARGET_MIN_C, costOf } from '../sim/climate';
import type { SnapAirCon, SnapClimate } from '../sim/snapTypes';
import type * as words from './roomWords';
import { fmtWatts } from './roomWords';

/** The air conditioner that the shop sells now to a player who has none, by its id, or null. The next step and the guide's card of the hot room lead there. */
export const airToBuy = ({ purchases, site }: Pick<Snapshot, 'purchases' | 'site'>): string | null =>
  site.climate.airCon === null
    ? (purchases.find((p) => p.id.startsWith('aircon') && p.locked === undefined)?.id ?? null)
    : null;

/** Under this many degrees a minute the room stands still. */
const STILL_C = 0.05;

export function airState({ airC, heatW, heldW, airCon, normalC }: SnapClimate): words.State {
  const deg = Math.round(airC);
  if (airCon?.on === true && !airCon.live) {
    return { tone: 'bad', word: 'No cooling', say: 'The circuit of the air conditioner has no power.' };
  }
  if (airCon?.on === true && airCon.coolingW > airCon.maxW * 0.98 && airC > airCon.targetC + 1) {
    return {
      tone: 'warn',
      word: 'At its limit',
      say: 'The air conditioner moves all the heat it can, and it is not enough.',
    };
  }
  if (deg >= HOT_ROOM_C) {
    return {
      tone: deg >= 35 ? 'bad' : 'warn',
      word: 'Hot room',
      say: 'Every part takes in this air, so every part runs hotter by as much.',
    };
  }
  if (deg > normalC && airCon?.on === true && Math.abs(airC - airCon.targetC) < 1) {
    return {
      tone: 'ok',
      word: 'Warm',
      say: 'The air conditioner holds what you set. It saves power, and parts run hotter.',
    };
  }
  if (deg > normalC) {
    return {
      tone: 'warn',
      word: heatW > heldW ? 'Gets warmer' : 'Warm',
      say: 'The building cannot take out all the heat.',
    };
  }
  if (deg < normalC) {
    return { tone: 'ok', word: 'Cool', say: 'Every part runs cooler by as much.' };
  }
  const by = airCon !== null && airCon.coolingW > 0 ? 'The air conditioner' : 'The building';
  return { tone: 'ok', word: 'Normal', say: `${by} holds this temperature.` };
}

interface HeatPart {
  id: 'building' | 'air' | 'left';
  name: string;
  watts: number;
  /** Of the length of the bar. */
  share: number;
}

/** Where the heat goes that comes in: out through the building, out through the air conditioner, or into the room, which gets warmer by it. */
export function heatParts({ heatW, warmingW, airCon }: SnapClimate): HeatPart[] {
  const air = airCon?.coolingW ?? 0,
    left = Math.max(0, warmingW),
    building = Math.max(0, heatW - air - warmingW),
    full = Math.max(1, building + air + left);
  const parts: HeatPart[] = [
    { id: 'building', name: 'The building takes', watts: building, share: building / full },
    { id: 'air', name: 'The air conditioner takes', watts: air, share: air / full },
    { id: 'left', name: 'Stays in the room', watts: left, share: left / full },
  ];
  return parts.filter((p) => Math.round(p.watts) > 0);
}

/** Where the temperature goes from here. */
export function trendOf({ airC, perMinuteC, settlesC }: SnapClimate): string {
  const to = `${Math.round(settlesC)} °C`;
  if (Math.abs(perMinuteC) < STILL_C || Math.round(settlesC) === Math.round(airC)) {
    return `It stays at about ${to}.`;
  }
  const speed = `${Math.abs(perMinuteC).toFixed(1)} °C a minute`;
  return perMinuteC > 0 ? `It gets warmer by ${speed}, up to ${to}.` : `It gets cooler by ${speed}, down to ${to}.`;
}

/** What one watt of the air conditioner does now. */
export const gainText = (gain: number): string => (gain > 0 ? `${gain.toFixed(1)} W of heat for each watt` : 'No heat');

interface TargetCost {
  targetC: number;
  drawW: number;
  /** Of the dearest one. */
  share: number;
  /** It is a hot room for the machines; or more heat comes in than the unit can move at this temperature. */
  kind: 'ok' | 'hot' | 'over';
}

/** What the unit takes to hold each temperature, with the heat of now. */
export function targetCosts({ heatW }: SnapClimate, { model }: SnapAirCon): TargetCost[] {
  // (the coldest is the dearest: nothing helps the unit there)
  const most = costOf(model, TARGET_MIN_C, heatW).drawW;
  return Array.from({ length: TARGET_MAX_C - TARGET_MIN_C + 1 }, (_, k) => {
    const targetC = TARGET_MIN_C + k,
      { drawW, holds } = costOf(model, targetC, heatW),
      warm = targetC >= HOT_ROOM_C ? 'hot' : 'ok';
    return { targetC, drawW, share: drawW / most, kind: holds ? warm : 'over' };
  });
}

/** A room that still does not count as hot: what the player can get by asking for less. */
const EASY_C = HOT_ROOM_C - 1;
/** Fewer watts than this are no reason to change the target. */
const SMALL_W = 15;

/** What the target costs against the other choice: a warmer room that still is not hot, or the normal one. */
export function tradeText(costs: readonly TargetCost[], targetC: number): string {
  const now = costs.find((c) => c.targetC === targetC),
    other = costs.find((c) => c.targetC === (targetC < EASY_C ? EASY_C : AMBIENT_C));
  if (!now || !other) {
    return '';
  }
  if (now.kind === 'over') {
    const held = costs.find((c) => c.kind !== 'over');
    return held
      ? `Too much heat to hold ${targetC} °C. The coldest that this unit can hold now is ${held.targetC} °C.`
      : 'Too much heat: this unit cannot hold any of these temperatures now.';
  }
  const less = Math.abs(now.drawW - other.drawW),
    apart = Math.abs(targetC - other.targetC);
  if (less < SMALL_W) {
    return `It takes ${fmtWatts(now.drawW)} to hold this. There is little heat to move, so the temperature costs almost nothing.`;
  }
  return targetC < EASY_C
    ? `It takes ${fmtWatts(now.drawW)} to hold this. ${other.targetC} °C takes ${fmtWatts(less)} less, but each part gets ${apart} °C hotter.`
    : `It takes ${fmtWatts(now.drawW)} to hold this, ${fmtWatts(less)} less than ${other.targetC} °C. Each part is ${apart} °C hotter for it.`;
}

const listOf = (names: readonly string[]): string =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** Which machines run slower because of heat, and if the room is the reason. Null: none. */
export function slowedText({ airC, normalC }: SnapClimate, machines: readonly MachineSummary[]): string | null {
  const slowed = machines.filter((m) => m.warnings.some((w) => w.kind === 'hot')).map((m) => m.name);
  if (slowed.length === 0) {
    return null;
  }
  const who = `Heat slows ${listOf(slowed)}.`;
  const over = Math.round(airC - normalC);
  return over > 0
    ? `${who} The room is ${over} °C over normal, so each part is ${over} °C hotter than it must be.`
    : `${who} The room is not the reason: look at the coolers and the fans.`;
}
