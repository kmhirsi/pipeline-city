// Game feature: queued and immediate part swaps. Every export is a `Game` method (see game.ts).

// Game feature: building the machine. Install and uninstall parts, the queued swap, cables, the inventory and its
// snapshot, clocks, and the sandbox's maximum rig. Every export is a `Game` method (see game.ts).

import { getSpec, hotSwap, isServer, placeName } from '..';
import { getRouterSpec } from '@/features/network/sim';
import type { Game } from '@/worker/game/game';
import type { KernelJob } from '@/worker/game/internal';
import type { Result, Snapshot } from '@/worker/game/types';
import { applySetUp } from '@/features/os/sim/setupApply';
import { without } from '@/features/os/sim/setupOrder';
import type * as orders from '@/features/os/sim/setupOrder';
import * as help from './swapHelp';

/** How long a machine stays off while its parts change (base ticks): the fans run down and the lights go out, then it starts by itself. */
const SWAP_TICKS = 3;

/**
 * The player's install: no manual power cycling. Off: install. On and idle: power off, install, and start again by itself after
 * `SWAP_TICKS` (`startsIn`; what stops the start is reported). On and working a job: queue the swap, it happens the moment the job is done
 * (`pendingSwaps` in the snapshot; several can wait, each for its own slot, and they share one power cycle). `install` stays the strict, powered-off primitive.
 */
export function swapInstall(this: Game, invId: string, slotId?: string): Result<{ pending: boolean }> {
  const item = this.inventory.find((i) => i.id === invId);
  if (!item) {
    return { ok: false, reason: `no inventory item "${invId}"` };
  }
  if (this.biz.machines.some((g) => g !== this && help.waitsFor(g, invId))) {
    return { ok: false, reason: 'this part is waiting to be fitted in another machine' };
  }
  if (getRouterSpec(item.spec) || !this.powered || this.fitsLive(item.spec)) {
    const r = this.install(invId, slotId);
    if (r.ok && this.startsIn > 0) {
      this.startsIn = SWAP_TICKS; // (one more part in the same restart)
    }
    return r.ok ? { ok: true, pending: false } : r;
  }
  const snap = this.inventorySnap().find((i) => i.id === invId);
  if (snap === undefined) {
    return { ok: false, reason: `no inventory item "${invId}"` };
  }
  if (!snap.installable) {
    return { ok: false, reason: snap.reason ?? 'nowhere to put this' };
  }
  const held = help.dataBlock(this, { invId, slotId });
  if (held !== null) {
    return { ok: false, reason: held };
  }
  if (this.jobInFlight()) {
    if (this.pendingSwaps.some((p) => p.invId === invId)) {
      return { ok: false, reason: `${snap.name} is already waiting to be fitted` };
    }
    // pick the slot now, so two queued parts never aim at the same one
    const taken = new Set(this.pendingSwaps.map((p) => p.slotId));
    const slot = slotId ?? [...snap.freeSlots, ...snap.swapSlots].find((s) => !taken.has(s));
    if (slot === undefined || slot === '') {
      return { ok: false, reason: 'every slot this part fits is already taken by a queued part' };
    }
    if (taken.has(slot)) {
      return { ok: false, reason: `another queued part is already waiting for the ${placeName(slot)}` };
    }
    this.pendingSwaps.push({ invId, slotId: slot });
    this.note('install', `${snap.name} will be swapped in as soon as the job is done`);
    return { ok: true, pending: true };
  }
  return this.swapNow({ invId, slotId, name: snap.name });
}

/** One part of an order to fit several: without a slot it goes where `install` puts it. */
export interface FitPart {
  invId: string;
  slotId?: string | undefined;
}

/** Fits several parts as one act of the player: a machine that is on and idle is switched off and on once, not once for each part. Gives the first reason that kept a part out. */
export function fitParts(this: Game, parts: readonly FitPart[]): Result {
  const done = help.plugFans(this, () => fitAll.call(this, parts));
  for (const p of this.pendingSwaps) {
    p.plug = p.plug === true || parts.some((x) => x.invId === p.invId);
  }
  if (this.powered && isServer(this.board)) {
    this.formatBlank(); // (its drives go in while it runs)
  }
  return done;
}

function fitAll(this: Game, parts: readonly FitPart[]): Result {
  const specOf = (invId: string): string => this.inventory.find((i) => i.id === invId)?.spec ?? '',
    together = this.powered && !this.jobInFlight() && !parts.some((p) => this.fitsLive(specOf(p.invId)));
  if (together && parts.length > 1) {
    const names = new Map(this.inventorySnap().map((i) => [i.id, i.name]));
    return this.swapMany(parts.map(({ invId, slotId }) => ({ invId, slotId, name: names.get(invId) ?? invId })));
  }
  const refused = parts.map((p) => this.swapInstall(p.invId, p.slotId)).find((r) => !r.ok);
  return refused ?? { ok: true };
}

/** Does this part go in and come out while the machine runs: the supplies and the fans of a server? */
export function fitsLive(this: Game, specId: string): boolean {
  const spec = getSpec(specId);
  return spec !== undefined && isServer(this.board) && hotSwap(spec);
}

/** Take one queued install out of the queue (all of them without an id). The part stays in the inventory. */
export function cancelSwap(this: Game, invId?: string): Result<{ cancelled: number }> {
  const before = this.pendingSwaps.length,
    order = this.setUpWaits,
    slotId = this.pendingSwaps.find((p) => p.invId === invId)?.slotId;
  this.pendingSwaps = invId === undefined ? [] : this.pendingSwaps.filter((p) => p.invId !== invId);
  this.setUpWaits = invId === undefined ? null : without(order, { invId, slotId });
  const parts = before - this.pendingSwaps.length,
    cancelled = parts > 0 || order === null || (invId !== undefined && order.os?.invId !== invId) ? parts : 1;
  if (!cancelled) {
    return { ok: false, reason: 'no queued install to cancel' };
  }
  if (!help.isWaiting(this)) {
    help.holdKernel(this, false);
  }
  this.note('install', cancelled === 1 ? 'queued install cancelled' : `${cancelled} queued installs cancelled`);
  return { ok: true, cancelled };
}

/** A job the machine would lose (or hold up) if it powered off now. */
export function jobInFlight(this: Game): boolean {
  if (this.os && this.kernelJobs().length > 0) {
    return true;
  }
  return this.plugged !== null && !this.plugged.done;
}

/** Power off (paying a finished key first), install, and start again when it was on. */
export function swapNow(
  this: Game,
  opts: { invId: string; slotId?: string | undefined; name: string },
): Result<{ pending: boolean }> {
  const r = this.swapMany([opts]);
  return r.ok ? { ok: true, pending: false } : r;
}

/**
 * Power off once (paying a finished key first), install every part in turn, and start once by itself if the machine was on (`startsIn`). A part that no
 * longer fits is skipped and noted. With no part to fit the machine does not go off.
 */
export function swapMany(
  this: Game,
  parts: { invId: string; slotId?: string | undefined; name: string }[],
  order: orders.SetUpOrder | null = null,
): Result<{ fitted: number }> {
  const held = parts.map((p) => help.dataBlock(this, p)),
    items = parts.filter((_, i) => held[i] === null),
    stays = held.find((h) => h !== null) ?? null;
  noteHeld(this, parts, held);
  if (items.length === 0 && order === null) {
    return { ok: false, reason: stays ?? 'nothing to fit' };
  }
  if (this.plugged?.done === true) {
    this.ejectKey();
  }
  const wasOn = this.powered;
  if (wasOn) {
    this.powerButton();
  }
  const { fitted, why } = fitEach(this, items);
  if (!fitted && order === null) {
    if (wasOn) {
      this.powerButton();
    }
    return { ok: false, reason: why || 'nothing to fit' };
  }
  for (const reason of order ? applySetUp(this, order) : []) {
    this.note('fault', `the machine is not set up: ${reason}`);
  }
  const block = wasOn ? this.startBlock() : null;
  if (block !== null) {
    const what = items.map((i) => i.name).join(', ') || 'The OS';
    return { ok: false, reason: `${what} installed, but the machine cannot start: ${block}` };
  }
  if (wasOn || this.startsIn > 0) {
    this.startsIn = SWAP_TICKS; // (a machine that is off for a change already has one start for both)
  }
  return { ok: true, fitted };
}

/** One of several parts stayed out: the log says why. */
function noteOut(g: Game, name: string, reason: string): void {
  g.note('fault', `${name} could not be fitted: ${reason}`);
}

function noteHeld(g: Game, parts: readonly { name: string }[], held: readonly (string | null)[]): void {
  for (const [i, { name }] of parts.entries()) {
    const why = held[i] ?? null;
    if (why !== null && parts.length > 1) {
      noteOut(g, name, why);
    }
  }
}

/** Installs the parts in turn: how many went in, and the last reason that kept one out. */
function fitEach(g: Game, items: readonly (FitPart & { name: string })[]): { fitted: number; why: string } {
  let fitted = 0,
    why = '';
  for (const it of items) {
    const r = g.install(it.invId, it.slotId);
    if (r.ok) {
      fitted++;
    } else {
      why = r.reason;
      if (items.length > 1) {
        noteOut(g, it.name, r.reason);
      }
    }
  }
  return { fitted, why };
}

/** The wait after a swap is over: the machine starts. What stops it is noted; a server that lost its power meanwhile starts when the power is back. */
function startAgain(g: Game): void {
  if (g.kind === 'server' && g.cutReason() !== null) {
    g.biz.site.power.waiting.add(g.id);
    return;
  }
  const on = g.powerButton();
  if (!on.ok) {
    g.note('fault', `the new part is in, but ${g.name} cannot start: ${on.reason}`);
  }
}

/** Each base tick: counts down to the start after a swap, and fits the parts that wait once no job needs the machine. */
export function applyPendingSwap(this: Game): void {
  if (this.startsIn > 0 && --this.startsIn === 0) {
    startAgain(this);
  }
  if (!help.isWaiting(this)) {
    return;
  }
  if (help.swapMustWait(this)) {
    help.holdKernel(this, true);
    return;
  }
  fitQueue(this);
}

/** The player does not wait for the jobs at work: the machine goes off now, and they start over (`swapWaitSnap` says which). */
export function hurrySwap(this: Game): Result {
  return help.isWaiting(this) ? fitQueue(this) : { ok: false, reason: 'no part waits to be fitted' };
}

/** What the parts that wait are waiting for: the jobs that would start over if the machine went off now, and a write that would tear. Nothing without such a part. */
export function swapWaitSnap(this: Game, kernel: KernelJob[]): Pick<Snapshot, 'swapWait'> {
  if (!help.isWaiting(this)) {
    return {};
  }
  const { plugged } = this,
    ids = new Set(kernel.filter((j) => help.WORK_AT_RISK.has(j.state)).map((j) => j.key)),
    keys = [...this.spool, ...(plugged ? [plugged] : [])].filter(
      (k) => ids.delete(k.id) || (!this.os && k === plugged && !k.done),
    );
  return {
    swapWait: { jobs: keys.map((k) => this.keySnap(k, kernel).label), writes: this.ports.some((p) => p.writing()) },
  };
}

/** Fits all the parts that wait and sets the machine up, in one restart. */
function fitQueue(g: Game): Result {
  const queue = g.pendingSwaps,
    order = g.setUpWaits;
  g.pendingSwaps = [];
  g.setUpWaits = null;
  const items: { invId: string; slotId: string; name: string }[] = [];
  for (const p of queue) {
    const snap = g.inventorySnap().find((i) => i.id === p.invId);
    if (!snap || !snap.installable) {
      g.note('install', 'a queued swap was dropped: it no longer fits');
    } else {
      items.push({ invId: p.invId, slotId: p.slotId, name: snap.name });
    }
  }
  if (items.length === 0 && order === null) {
    return { ok: true };
  }
  const fit = (): Result => g.swapMany(items, order),
    r = queue.some((p) => p.plug === true) ? help.plugFans(g, fit) : fit();
  if (!r.ok) {
    g.note('fault', r.reason);
  }
  return r;
}

/** The router is external (own power): it goes into its spot, or comes out, whether the PC is on or off. */
