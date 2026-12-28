// Is there power left for one more machine? Said before the player pays for it (`PowerShort.tsx`): the sale itself stays allowed.

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import { ratedW } from './circuits';
import { inPlay, overloaded, wattsOf } from './expected';
import type { PowerShort } from './snapTypes';
import type { Place } from './types';

/** A machine that can be bought: the one it will be like, and where it will get its power. */
export interface Spot {
  id: string;
  like: Game;
  place: Place;
}

/** What each of them finds too little power for, by its id: nothing for the ones that fit. */
export function powerShorts(biz: Business, spots: readonly Spot[]): Record<string, PowerShort> {
  const out: Record<string, PowerShort> = {},
    on = biz.machines.filter((m) => m.powered).map((m) => inPlay(m)),
    used = wattsOf(biz, on, true);
  for (const { id, like, place } of spots) {
    // (no machine has this id: its cords go where those of a new machine go)
    const more = wattsOf(biz, [{ ...inPlay(like), id: -1, place }], false),
      over = overloaded(biz, used, more);
    if (over) {
      out[id] = { circuit: over.name, freeW: Math.max(0, ratedW(over) - used[over.id]) };
    }
  }
  return out;
}
