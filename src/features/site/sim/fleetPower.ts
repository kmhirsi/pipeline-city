// The power button of every machine at once (SITE.md "Every machine at once"): it starts the ones that can start, as far as the breakers hold.

import { bootCheck } from '../../board/sim';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { inPlay, overloaded, wattsOf } from './expected';
import { inParts } from './machines';

/** Why a breaker would not hold this machine beside the ones that run, or null. */
function couldTrip(biz: Business, next: Game): string | null {
  const on = biz.machines.filter((m) => m.powered && m !== next).map((m) => inPlay(m)),
    over = overloaded(biz, wattsOf(biz, on, true), wattsOf(biz, [inPlay(next)], false));
  return over ? `the ${over.name.toLowerCase()} could trip its breaker` : null;
}

/** Starts one machine, as far as the breakers hold: why it stays off, or null once it runs. */
export function startMachine(biz: Business, g: Game): string | null {
  const { noPower, post } = bootCheck(g.board, g.cables),
    why = noPower ?? post?.reason ?? couldTrip(biz, g);
  if (why !== null) {
    return why;
  }
  const r = g.powerButton();
  return r.ok ? null : r.reason;
}

function startAll(biz: Business): Result {
  const stay = biz.machines
    // (a server that waits for the power to come back starts by itself: a press would make it forget that. A machine in Parts is not in the room.)
    .filter((g) => !g.powered && !inParts(g) && !biz.site.power.waiting.has(g.id))
    .flatMap((g) => {
      const why = startMachine(biz, g);
      return why === null ? [] : [{ name: g.name, why }];
    });
  const [first, ...more] = stay;
  if (first === undefined) {
    return { ok: true };
  }
  const who = more.length > 0 ? `${first.name} and ${more.length} more stay off` : `${first.name} stays off`;
  return { ok: false, reason: `${who}: ${first.why}` };
}

/** Starts or stops every machine. The order is the one in which they were bought, so the first machines have the power when there is not enough for all. */
export function powerAll(biz: Business, on: boolean): Result {
  if (on) {
    return startAll(biz);
  }
  for (const g of biz.machines.filter((m) => m.powered)) {
    g.powerButton();
  }
  for (const g of biz.machines) {
    g.startsIn = 0; // (one that is off for a swap stays off)
  }
  biz.site.power.waiting.clear();
  return { ok: true };
}
