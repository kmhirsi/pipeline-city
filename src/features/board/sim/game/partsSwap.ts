// Game feature: queued and immediate part swaps. Every export is a `Game` method (see game.ts).

// Game feature: building the machine. Install and uninstall parts, the queued swap, cables, the inventory and its
// snapshot, clocks, and the sandbox's maximum rig. Every export is a `Game` method (see game.ts).

import { getSpec, hotSwap, isServer, placeName } from '..';
import { fansOut } from '../alerts/setup';
import { getRouterSpec } from '@/features/network/sim';
import { JobState, OS_HEADER, OS_HEADER_BASE } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

/**
 * The player's install: no manual power cycling. Off: install. On and idle: power off, install, power back on (a
 * refusal to boot is reported). On and working a job: queue the swap, it happens the moment the job is done
 * (`pendingSwaps` in the snapshot; several can wait, each for its own slot, and they share one power cycle). `install` stays the strict, powered-off primitive.
 */
export function swapInstall(this: Game, invId: string, slotId?: string): Result<{ pending: boolean }> {
  const item = this.inventory.find((i) => i.id === invId);
  if (!item) {
    return { ok: false, reason: `no inventory item "${invId}"` };
  }
  if (this.biz.machines.some((g) => g !== this && g.pendingSwaps.some((p) => p.invId === invId))) {
    return { ok: false, reason: 'this part is waiting to be fitted in another machine' };
  }
  if (getRouterSpec(item.spec) || !this.powered || this.fitsLive(item.spec)) {
    const r = this.install(invId, slotId);
    return r.ok ? { ok: true, pending: false } : r;
  }
  const snap = this.inventorySnap().find((i) => i.id === invId);
  if (snap === undefined) {
    return { ok: false, reason: `no inventory item "${invId}"` };
  }
  if (!snap.installable) {
    return { ok: false, reason: snap.reason ?? 'nowhere to put this' };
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

/** Runs `fit` and plugs the cable of each fan that it brought: a button has no hand to do it. In the first build the player plugs them. */
function plugFans<T>(g: Game, fit: () => T): T {
  const loose = (): string[] => fansOut(g.board, g.cables).map((c) => c.id),
    was = new Set(loose()),
    done = fit();
  for (const id of g.progress.poweredOn ? loose() : []) {
    if (!was.has(id)) {
      g.connectCable(id);
    }
  }
  return done;
}

/** Fits several parts as one act of the player: a machine that is on and idle is switched off and on once, not once for each part. Gives the first reason that kept a part out. */
export function fitParts(this: Game, parts: readonly FitPart[]): Result {
  const done = plugFans(this, () => fitAll.call(this, parts));
  for (const p of this.pendingSwaps) {
    p.plug = p.plug === true || parts.some((x) => x.invId === p.invId);
  }
  if (this.powered && isServer(this.board)) {
    formatNew(this); // (its drives go in while it runs)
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
  const before = this.pendingSwaps.length;
  this.pendingSwaps = invId === undefined ? [] : this.pendingSwaps.filter((p) => p.invId !== invId);
  const cancelled = before - this.pendingSwaps.length;
  if (!cancelled) {
    return { ok: false, reason: 'no queued install to cancel' };
  }
  if (this.pendingSwaps.length === 0) {
    holdKernel(this, false);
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

/** The states of a job that a power-off would make the kernel do again. A job that waits is on the drive or on its key: the next boot reads it back. */
const WORK_AT_RISK: ReadonlySet<number> = new Set([JobState.Running, JobState.Result, JobState.Sending]);

/** While a part waits, the kernel starts no job: it reads its program slots from the boot header at each start. With clients online its queue is never empty, so the part would wait for ever. */
function holdKernel(g: Game, hold: boolean): void {
  if (g.os && g.powered && g.pch.osMode && !g.postError) {
    const slots = hold ? 0 : g.osProgramSlots(g.os.spec);
    g.machine.bus.store32(OS_HEADER_BASE + 4 * OS_HEADER.PROGRAM_SLOTS, slots);
  }
}

/** Must a part that waits go on waiting: for a job at work, or for a write that a power-off would tear? */
function swapMustWait(g: Game): boolean {
  if (!g.os) {
    return g.jobInFlight();
  }
  return g.kernelJobs().some((j) => WORK_AT_RISK.has(j.state)) || g.ports.some((p) => p.writing());
}

/** Power off (paying a finished key first), install, and power back on when it was on. */
export function swapNow(
  this: Game,
  opts: { invId: string; slotId?: string | undefined; name: string },
): Result<{ pending: boolean }> {
  const r = this.swapMany([opts]);
  return r.ok ? { ok: true, pending: false } : r;
}

/** Formats the drives that nothing was ever written on, as a press fits them: else a PC must go off once more for it, and nothing says so. */
function formatNew(g: Game): void {
  for (const { id } of g.osDrives()) {
    // (a drive that has just gone in has no disk until the machine starts)
    if ((g.disks.get(id)?.mount ?? 'unformatted') === 'unformatted' && g.formatBlock(id) === null) {
      g.formatDrive(id);
    }
  }
}

/** Power off once (paying a finished key first), install every part in turn, and power back on once if the machine was on. A part that no longer fits is skipped and noted. */
export function swapMany(
  this: Game,
  items: { invId: string; slotId?: string | undefined; name: string }[],
): Result<{ fitted: number }> {
  if (this.plugged?.done === true) {
    this.ejectKey();
  }
  const wasOn = this.powered;
  if (wasOn) {
    this.powerButton();
  }
  let fitted = 0,
    why = '';
  for (const it of items) {
    const r = this.install(it.invId, it.slotId);
    if (r.ok) {
      fitted++;
    } else {
      why = r.reason;
      if (items.length > 1) {
        this.note('fault', `${it.name} could not be fitted: ${r.reason}`);
      }
    }
  }
  if (!fitted) {
    if (wasOn) {
      this.powerButton();
    }
    return { ok: false, reason: why || 'nothing to fit' };
  }
  if (wasOn) {
    formatNew(this);
    const on = this.powerButton();
    if (!on.ok) {
      return {
        ok: false,
        reason: `${items.map((i) => i.name).join(', ')} installed, but the machine cannot start: ${on.reason}`,
      };
    }
  }
  return { ok: true, fitted };
}

export function applyPendingSwap(this: Game): void {
  if (this.pendingSwaps.length === 0) {
    return;
  }
  if (swapMustWait(this)) {
    holdKernel(this, true);
    return;
  }
  const queue = this.pendingSwaps;
  this.pendingSwaps = [];
  const items: { invId: string; slotId: string; name: string }[] = [];
  for (const p of queue) {
    const snap = this.inventorySnap().find((i) => i.id === p.invId);
    if (!snap || !snap.installable) {
      this.note('install', 'a queued swap was dropped: it no longer fits');
    } else {
      items.push({ invId: p.invId, slotId: p.slotId, name: snap.name });
    }
  }
  if (items.length === 0) {
    return;
  }
  const fit = (): Result => this.swapMany(items),
    r = queue.some((p) => p.plug === true) ? plugFans(this, fit) : fit();
  if (!r.ok) {
    this.note('fault', r.reason);
  }
}

/** The router is external (own power): it goes into its spot, or comes out, whether the PC is on or off. */
