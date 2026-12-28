// The power button of every machine at once (SITE.md "Every machine at once"): it starts the ones that can start, as far as the breakers hold.

import { bootCheck, fullDrawW } from '../../board/sim';
import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { CIRCUITS, ratedW } from './circuits';
import { consumerOf, inParts } from './machines';
import { noLoads, plugMachine, sumW } from './power';
import { plugRest } from './siteTick';

/** What a machine takes in play, of what it takes flat out: a full room peaks near 0.44 (SITE.md), and a little stays free. */
const IN_PLAY = 0.5;

/** The circuit that would carry more than its breaker is rated for if `next` worked too, or null. */
function overloaded(biz: Business, next: Game): string | null {
  const { power, racks } = biz.site,
    loads = noLoads(racks);
  for (const g of biz.machines.filter((m) => m.powered || m === next)) {
    plugMachine(power, { ...consumerOf(g), watts: Math.max(g.wallW, fullDrawW(g.board) * IN_PLAY) }, loads);
  }
  plugRest(biz, loads); // (counted here: a loaded game starts its machines before the first tick)
  for (const { id } of racks.list) {
    const watts = sumW(loads[id] ?? []);
    if (watts > 0) {
      loads[power.batteryCircuit(id)].push({ id: `battery.${id}`, name: id, kind: 'battery', watts });
    }
  }
  const over = CIRCUITS.find((c) => power.has(c.id) && sumW(loads[c.id]) > ratedW(c));
  return over ? `the ${over.name.toLowerCase()} could trip its breaker` : null;
}

/** Starts one machine, as far as the breakers hold: why it stays off, or null once it runs. */
export function startMachine(biz: Business, g: Game): string | null {
  const { noPower, post } = bootCheck(g.board, g.cables),
    why = noPower ?? post?.reason ?? overloaded(biz, g);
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
  biz.site.power.waiting.clear();
  return { ok: true };
}
