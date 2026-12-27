// What the unit shows and how hard it works, from the room's climate. Pure.
import type { SnapClimate } from '@/features/site/sim/snapTypes';

/** How the unit stands: no power on its circuit, switched off, on with nothing to move, on, and on at its limit in a room that is still too warm. */
type Mode = 'dead' | 'off' | 'idle' | 'on' | 'limit';

export interface Look {
  mode: Mode;
  /** The heat it moves, of the most it can (0 to 1). */
  load: number;
  /** The room, and what the unit holds (whole °C). */
  roomC: number;
  targetC: number;
  drawW: number;
}

export function lookOf({ airC, airCon: a }: SnapClimate): Look {
  const load = a && a.live && a.on ? Math.min(1, a.coolingW / a.maxW) : 0,
    rest = { load, roomC: Math.round(airC), targetC: a?.targetC ?? 25, drawW: Math.round((a?.drawW ?? 0) / 10) * 10 };
  if (a?.live !== true) {
    return { mode: 'dead', ...rest };
  }
  if (!a.on) {
    return { mode: 'off', ...rest };
  }
  if (load > 0.98 && airC > a.targetC + 1) {
    return { mode: 'limit', ...rest };
  }
  return { mode: load > 0.01 ? 'on' : 'idle', ...rest };
}

/** Does it blow air? */
export const blows = ({ mode }: Look): boolean => mode !== 'dead' && mode !== 'off';
