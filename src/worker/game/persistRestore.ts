// Game feature: loading a save. Putting a parsed save back into a fresh game, one part at a time (docs/SAVE.md).
// The exports are `Game` methods (persist.ts re-exports them, see game.ts); the unexported helpers are the parts, run in order.
// The parts of one machine (its board, cables, drives, plugged key...) are in persistMachine.ts.

import { SANDBOX_MONEY } from '../../features/economy/sim/economy';
import { restoreBalancer } from '../../features/network/sim/balancerSave';
import type { Game } from './game';
import * as dexTable from '../../features/jobs/sim/jobdex';
import * as jobHistory from '../../features/jobs/sim/joblog';
import * as levelTable from '../../features/economy/sim/levels';
import { Prng } from '../../core/sim/prng';
import * as machineParts from './persistMachine';
import type * as saveFormat from './save';
import { restoreSite } from './site/siteSave';

/** The sandbox's own edits: the pinned level and what is switched off (an id that no longer exists is dropped). */
function restoreSandbox(g: Game, s: saveFormat.Save): void {
  if (s.sandboxLevel !== undefined) {
    g.sandboxLevel = s.sandboxLevel;
  }
  const classes = new Set<string>(levelTable.JOB_CLASSES.map((c) => c.id)),
    kinds = new Set(dexTable.JOB_DEX.filter((e) => e.planned !== true).map((e) => e.id));
  g.sandboxOff = new Set((s.sandboxOff ?? []).filter((id): id is levelTable.JobClassId => classes.has(id)));
  g.sandboxKindsOff = new Set((s.sandboxKindsOff ?? []).filter((id) => kinds.has(id)));
}

/** The random stream, the money, the counters and the parts in the drawer. */
function restoreCounters(g: Game, s: saveFormat.Save): void {
  g.machine.prng.setState(s.prngState);
  g.money = g.sandbox ? SANDBOX_MONEY : s.money;
  if (g.sandbox) {
    restoreSandbox(g, s);
  }
  g.baseTick = s.baseTick;
  g.nextKeyId = s.nextKeyId;
  g.completed = s.completed;
  g.errors = s.errors;
  g.dropped = s.dropped;
  g.avgTurnaround = s.avgTurnaround;
  g.repParts = { ...s.repParts };
  g.lastCompleted = s.lastCompleted && { ...s.lastCompleted };
  g.inventory = s.inventory.map((i) => ({ ...i }));
  g.nextInvId = s.nextInvId;
}

// oxlint-disable-next-line unicorn/prefer-structured-clone, typescript/no-unsafe-type-assertion -- a save is JSON data: structuredClone keeps what JSON drops, and JSON gives back the shape it was given
const jsonCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** A saved job-log line that still has its id and type (the file is untrusted: a line may be null). */
const isLogEntry = (e: Partial<jobHistory.JobLogEntry> | null | undefined): boolean =>
  typeof e?.id === 'number' && typeof e.type === 'string';

/** The lessons done, the job almanac and the job log. */
function restoreHistory(g: Game, s: saveFormat.Save): void {
  g.progress = { ...s.progress, mainsConnected: s.progress.mainsConnected ?? true }; // a save from before the cord needs no lesson on it
  // The first boot marks when clients start arriving; a save without the field (older v4) restarts it at the load tick.
  g.firstBootTick = s.progress.poweredOn ? (s.firstBootTick ?? s.baseTick) : null;
  g.declined = s.declined ?? 0;
  g.dex = s.jobDex ? jsonCopy(s.jobDex) : {};
  g.jobLog = Array.isArray(s.jobLog)
    ? jsonCopy(s.jobLog)
        .filter((e) => isLogEntry(e))
        .slice(-jobHistory.JOB_LOG_CAP)
    : [];
  g.expired = s.expired ?? 0;
}

/** The client base and the level (campaign only). */
function restoreLevel(g: Game, s: saveFormat.Save): void {
  if (g.sandbox) {
    return;
  }
  if (s.clientBase !== undefined) {
    g.clientBase = s.clientBase;
    g.lvl = levelTable.levelFor(g.clientBase);
    g.levelTicks = Object.fromEntries(Object.entries(s.levelTicks ?? {}).map(([k, v]) => [Number(k), v]));
    return;
  }
  // A save from before levels: an average point per job so far, the level derived from it, no celebration. Parts
  // already installed stay (the level only gates what can be bought).
  g.clientBase = s.completed * 1.1;
  g.lvl = levelTable.levelFor(g.clientBase);
  g.levelTicks = { [g.lvl]: s.baseTick };
}

function restoreBill(g: Game, s: saveFormat.Save): void {
  if (!s.bill || g.sandbox) {
    return;
  }
  const b = s.bill;
  g.wattTicks = b.wh * 3600;
  g.billedWh = b.billedWh;
  // A saved clock keeps its due tick; a save from before the bill starts its clock at the first tick (see `billTick`).
  g.nextBillTick = b.nextTick;
  g.unpaid = b.unpaid;
  g.unpaidSince = b.unpaidSince;
  g.powerCut = b.powerCut;
  g.billPaid = b.paid;
  g.lastBill = b.last && { ...b.last };
}

/** The plan, the router and the ethernet cable. */
function restoreNet(g: Game, s: saveFormat.Save): void {
  if (s.net) {
    g.ispTier = s.net.ispTier;
    g.routerTier = s.net.routerTier;
    g.networkLinked = s.net.networkLinked;
    g.deadTicks = s.net.deadTicks;
  }
  machineParts.restoreLan(g, s.net?.lan ?? null);
}

/** The waiting keys, the network's offers and spool, and the plugged key. */
function restoreKeys(g: Game, s: saveFormat.Save): void {
  // A save from before the retired flag, whose link had been up: its USB keys are retired (the rule of the link's return).
  const legacyRetired = s.net?.networkLinked === true;
  g.tray.set(s.tray.map((k) => g.rebuild({ ...k, retired: k.retired ?? legacyRetired })));
  if (s.net) {
    g.offersQ.set(s.net.offers.map((k) => g.rebuild(k)));
    machineParts.restoreSpool(g, s.net.spool);
  }
  if (s.plugged) {
    machineParts.restorePlugged(g, s.plugged, legacyRetired);
  }
}

/** What the business keeps about its machines (a one-PC save has none of it). */
function restoreFleet(g: Game, s: saveFormat.Save): void {
  if (!s.fleet) {
    return;
  }
  const { biz } = g;
  g.name = s.fleet.firstName;
  biz.nextMachineId = s.fleet.nextId;
  biz.marketRng = s.fleet.clientRng === null ? null : new Prng(s.fleet.clientRng);
  biz.room.ports = { ...s.fleet.ports };
  restoreBalancer(biz.room.balancer, s.fleet.balancer);
}

/**
 * Put a parsed save into this fresh game (`Game.fromSave` builds the game and calls this, then adds the other machines). The machine loads powered off; a
 * plugged key stays plugged and its job restarts from boot at the next power-on.
 */
export function restoreSave(this: Game, s: saveFormat.Save): void {
  machineParts.restoreBoard(this, s);
  restoreCounters(this, s);
  machineParts.restoreCables(this, s);
  restoreHistory(this, s);
  restoreLevel(this, s);
  restoreBill(this, s);
  this.tradeRestore(s.business);
  restoreNet(this, s);
  machineParts.restoreVideo(this, s);
  restoreFleet(this, s);
  restoreSite(this.biz.site, s.site);
  this.log = [];
  machineParts.restoreOs(this, s);
  if (s.contracts) {
    this.restoreContracts(s.contracts);
  }
  machineParts.regenerate(() => {
    restoreKeys(this, s);
  });
  machineParts.settle(this, s.tripped);
}

/** Puts an entry of the save's `machines` into this fresh machine. The business (the router too) is already back. */
export function restoreMachine(this: Game, m: saveFormat.SavedMachine): void {
  machineParts.restoreBoard(this, m);
  this.machine.prng.setState(m.prngState);
  this.errors = m.errors;
  machineParts.restoreCables(this, m);
  this.wattTicks = m.wh * 3600;
  machineParts.restoreLan(this, m.lan);
  machineParts.restoreVideo(this, m);
  machineParts.restoreOs(this, m);
  machineParts.regenerate(() => {
    machineParts.restoreSpool(this, m.spool);
    if (m.plugged) {
      machineParts.restorePlugged(this, m.plugged);
    }
  });
  machineParts.settle(this, m.tripped);
}
