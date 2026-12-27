// The jobs of the running order: its client sends one when a machine is up and few of them wait. Plain helper for orders.ts, not a `Game` method.

import type { Game } from '@/worker/game/game';
import { taskNeeds } from '../../../jobs/sim/jobdex';
import { longJobTicks } from '../jobTicks';
import { needsMet } from '../levels';
import type { Order } from './book';
import { ORDER } from './config';
import { entryOf } from './terms';

const MIX = 0x9e_37_79_b1;

/** The next job, as the save would build it again: its data follow from the order's seed and its number. */
function nextJob(g: Game, o: Order): ReturnType<Game['rebuild']> {
  const { entry, cls } = entryOf(o.kind);
  const key = g.rebuild({
    id: g.nextKeyId++,
    template: entry.template,
    seed: (o.seed + Math.imul(o.sent, MIX)) >>> 0,
    scale: entry.scale ?? cls.scale,
    arrival: g.baseTick,
    deadline: g.baseTick + g.deadlineTicks(),
    cls: cls.id,
  });
  key.deadline += longJobTicks(key);
  return key;
}

export function sendNext(g: Game, o: Order): void {
  const { entry, cls } = entryOf(o.kind);
  const online = (g.networkLinked && !g.usbFallback()) || cls.id === 'web';
  const line = online ? g.offersQ : g.tray;
  const machines = online ? g.biz.serversFor(cls.id) : g.biz.machines;
  if (g.networkLinked && !g.usbFallback()) {
    // The client is online (again): what he left on the desk comes over the network.
    o.keys = o.keys.filter((id) => g.tray.take(id) === undefined);
  }
  if (o.keys.length >= ORDER.ahead * machines.length || line.waiting().length >= g.cfg.queueCap - ORDER.free) {
    return;
  }
  const needs = taskNeeds(entry);
  if (!machines.some((m) => m.powered && needsMet(needs, m.caps()).ok)) {
    return; // the client waits while the player works on the PC
  }
  const key = nextJob(g, o);
  o.sent++;
  o.keys.push(key.id);
  line.offer(key);
  g.dexSeen(key);
}
