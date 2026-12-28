// "One more like this" (GAME.md "A copy of a machine"): one press buys a copy, builds it, puts it in the room, gives it a share of the original's clients and starts it.
// One more press takes all of it back.
import { CLIENT_PORTS } from '../../network/sim/ports';
import { startMachine } from '../../site/sim/fleetPower';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';
import { copyMachine } from './copyMachine';
import { watchBuy } from './watchBuy';

/** The copy takes a share of each type of client that the original serves, where the player splits by hand and the load balancer can share them. While the router shares there is nothing to do. */
function shareClients(from: Game, to: Game): void {
  const { biz } = from;
  if (biz.room.sharing !== 'hand' || biz.room.balancer.machine === null) {
    return;
  }
  for (const { id, classes } of CLIENT_PORTS) {
    const has = biz.serversFor(classes[0] ?? '');
    if (has.includes(from)) {
      from.setGroup(id, [...has.map((m) => m.id), to.id]);
    }
  }
}

/** One more machine like this one, that works. When it cannot start, it stays off and the news says why. */
export function oneMore(g: Game): Result<{ machine: number }> {
  const { biz, money } = g,
    { result: made, items, whole } = watchBuy(g, () => copyMachine(g)),
    copy = made.ok ? biz.machine(made.machine) : undefined;
  if (!copy || !whole) {
    return made;
  }
  shareClients(g, copy);
  const inRoom = copy.kind === 'server' || copy.place !== null,
    off = inRoom ? startMachine(biz, copy) : 'the room has no free place for its case';
  g.noteDeal({
    kind: 'buy',
    name: copy.name,
    money: money - g.money,
    items,
    whole,
    ...(off === null ? {} : { off }),
  });
  return made;
}
