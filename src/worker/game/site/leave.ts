// A machine or a rack leaves the business (features/economy/GAME.md "Selling a whole machine"), and can come back as it was. Plain functions, not `Game` methods.
// Every step gives what undoes it, so nothing else has to know what a machine touches.

import { CLIENT_PORTS } from '../../../features/network/sim/ports';
import { sendTo } from '../../../features/network/sim/portTable';
import type { Business } from '../business';
import type { Game } from '../game';
import type * as racks from './racks';
import { hangSmall } from './smallSwitch';

/** Puts back what a step took. */
export type Back = () => void;

/** Why this machine cannot leave, or null. */
export function staysWhy(g: Game): string | null {
  const { biz } = g,
    data = biz.contracts.filter((c) => (c.machine ?? 1) === g.id).length,
    comes = biz.contracts.some((c) => c.move !== undefined && (c.move.machine ?? 1) === g.id);
  if (g === biz.first) {
    return `${g.name} is your first PC: it stays. You can move it or change its parts`;
  }
  if (biz.room.balancer.machine === g.id) {
    return `the load balancer runs on ${g.name}: put it on another machine first`;
  }
  if (data > 0) {
    return `${g.name} stores the files of ${data === 1 ? 'a client' : `${data} clients`} under contract: move ${data === 1 ? 'it' : 'them'} to another machine, or wait until ${data === 1 ? 'it ends' : 'they end'}`;
  }
  return comes ? `the files of a client are on their way to ${g.name}: cancel that move first` : null;
}

/** Off, and its jobs go back to the clients: they send them again to the machines that stay. */
function empty(g: Game): Back {
  const runs = g.powered,
    wasOn = runs || g.startsIn > 0;
  g.startsIn = 0;
  if (g.plugged?.done === true) {
    g.ejectKey();
  }
  g.cancelSwap();
  if (runs) {
    g.powerButton();
  }
  for (const k of g.spool) {
    k.attempts++;
    g.offersQ.giveBack(k);
  }
  g.spool = [];
  if (g.plugged) {
    g.tray.giveBack(g.plugged);
    g.plugged = null;
    g.pchKey = null;
  }
  return () => {
    if (wasOn) {
      g.powerButton();
    }
  };
}

/** Its clients go to the machines that shared them with it, else to the first one. */
function dropRoutes(g: Game): Back {
  const { room, first } = g.biz,
    { balancer } = room,
    types = CLIENT_PORTS.map((p) => p.id),
    shared = types.filter((t) => balancer.groups[t]?.includes(g.id) === true),
    alone = types.filter((t) => room.ports[t] === g.id);
  for (const t of shared) {
    const [one, ...more] = (balancer.groups[t] ?? []).filter((id) => id !== g.id);
    if (more.length > 0 && one !== undefined) {
      balancer.groups = { ...balancer.groups, [t]: [one, ...more] };
    } else {
      sendTo(g.biz.machine(one) ?? first, t);
    }
  }
  for (const t of alone) {
    sendTo(first, t);
  }
  return () => {
    for (const t of shared) {
      const rest = balancer.groups[t] ?? [room.ports[t] ?? first.id];
      balancer.groups = { ...balancer.groups, [t]: [...rest, g.id] };
    }
    for (const t of alone) {
      sendTo(g, t);
    }
  };
}

/** Its place in a rack, for a server. */
function dropGear({ biz, id }: Game): Back {
  const at = biz.site.racks.serverAt(id),
    rack = at && biz.site.racks.stands.get(at.rack);
  if (rack) {
    rack.gear = rack.gear.filter((x) => x !== at.gear);
  }
  return () => {
    if (rack) {
      rack.gear.push(at.gear);
    }
  };
}

/** The cords of its supplies. */
function dropCords({ biz, id }: Game): Back {
  const { feeds, waiting } = biz.site.power,
    own = feeds.get(id);
  feeds.delete(id);
  waiting.delete(id);
  return () => {
    if (own) {
      feeds.set(id, own);
    }
  };
}

/** Out of the list. The view goes to the machine before it that stands in the room. */
function dropOut(g: Game): Back {
  const { biz } = g,
    { machines } = biz,
    at = machines.indexOf(g),
    seen = biz.focus === g.id;
  machines.splice(at, 1);
  if (seen) {
    show(machines.slice(0, at).findLast((m) => m.kind === 'server' || m.place !== null) ?? biz.first);
  }
  hangSmall(biz);
  return () => {
    machines.splice(at, 0, g);
    hangSmall(biz);
    if (seen) {
      show(g);
    }
  };
}

function show(g: Game): void {
  g.biz.focus = g.id;
  g.pacer.show();
}

/** Runs the steps back, the last one first. */
const all =
  (steps: readonly Back[]): Back =>
  () => {
    for (const back of steps.toReversed()) {
      back();
    }
  };

/** Takes a machine out of the business (`staysWhy` says when it cannot go). What comes back brings it back, and starts it if it ran. */
export function takeOut(g: Game): Back {
  const start = empty(g),
    list = dropOut(g);
  return all([start, list, dropCords(g), dropGear(g), dropRoutes(g)]);
}

/** Takes a rack out of the room, with its gear and its servers. */
export function takeRackOut(biz: Business, rack: racks.Rack): Back {
  const { racks: own, power } = biz.site,
    servers = biz.machines.filter((g) => rack.gear.some((x) => x.machine === g.id)).map((g) => takeOut(g)),
    batteries = [...power.batteries].filter(([id]) => rack.gear.some((x) => x.id === id)),
    order = [...own.stands];
  own.stands.delete(rack.id);
  for (const [id] of batteries) {
    power.batteries.delete(id);
  }
  return all([
    ...servers,
    () => {
      const now = [...own.stands].filter(([id]) => !order.some(([x]) => x === id));
      own.stands.clear();
      for (const [id, r] of [...order, ...now]) {
        own.stands.set(id, r);
      }
      for (const [id, b] of batteries) {
        power.batteries.set(id, b);
      }
    },
  ]);
}
