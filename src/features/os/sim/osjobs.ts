// Game feature: the operating system's jobs. The kernel's job table, read and written straight in RAM, and the spooled
// jobs. Every export is a `Game` method (see game.ts; `os.ts` hands them on).

import { JobState, KSLOT, KSLOT_BYTES, NET_KEY, NICA, NICK, PCH_RESULT_WORDS } from '@/core/sim/memmap';
import { must } from '../../cpu/sim/must';
import * as osSim from '.';
import type { Game } from '@/worker/game/game';
import type { Key, KernelJob } from '@/worker/game/internal';
import type { Result } from '@/worker/game/types';

/** The kernel's job table, read straight from RAM (empty unless the kernel is up). */
export function kernelJobs(this: Game): KernelJob[] {
  if (!this.powered || !this.pch.osMode || this.postError) {
    return [];
  }
  const { bus } = this.machine;
  const out: KernelJob[] = [];
  const tab = osSim.jobTableFor(must(this.os, 'installed OS').spec.tier);
  for (let i = 0; i < tab.slots; i++) {
    const at = tab.base + i * KSLOT_BYTES;
    const state = bus.load32(at + KSLOT.STATE);
    if (state === JobState.Free) {
      continue;
    }
    const key = bus.load32(at + KSLOT.KEY) >>> 0;
    if (key === 0) {
      continue; // taken back while the kernel was starting it (`freeKernelSlot`)
    }
    // a job that came over the network has the top bit set (the NIC driver): `key` is the id without it
    out.push({
      slot: i,
      state,
      key: (key & ~NET_KEY) >>> 0,
      net: (key & NET_KEY) !== 0,
      len: bus.load32(at + KSLOT.LEN),
      seq: bus.load32(at + KSLOT.SEQ),
    });
  }
  return out;
}

/** The result text the kernel kept in job slot `slot` (up to the first NUL). */
export function kernelResult(this: Game, slot: number): string {
  const { bus } = this.machine;
  const { base } = osSim.jobTableFor(must(this.os, 'installed OS').spec.tier);
  let s = '';
  for (let i = 0; i < PCH_RESULT_WORDS * 4; i++) {
    const b = bus.load8(base + slot * KSLOT_BYTES + KSLOT.RESULT + i);
    if (b === 0) {
      break;
    }
    s += String.fromCodePoint(b);
  }
  return s.trimEnd();
}

/**
 * Free the job table's slot of a job. The kernel may be about to start a queued one: it claims the job in one atomic step (`claimJob`) and starts nothing when the slot is free. For the few
 * instructions until it has seen that, the state may read Running, so the key goes too (`kernelJobs` skips a slot with none). `poke32`: on OS 1 the protection unit guards the table while a job
 * runs, and a plain store would leave the slot as it is and kill that job.
 */
export function freeKernelSlot(this: Game, keyId: number): void {
  const { bus } = this.machine;
  for (const j of this.kernelJobs()) {
    if (j.key !== keyId) {
      continue;
    }
    const at = osSim.jobTableFor(must(this.os, 'installed OS').spec.tier).base + j.slot * KSLOT_BYTES;
    if (j.state === JobState.Queued) {
      bus.poke32(at + KSLOT.SEQ, osSim.SEQ_LEFT); // a server's ring still has the slot
      bus.poke32(at + KSLOT.DEAD, 0); // `REQUEUED` was this job's, not the next one's
    }
    bus.poke32(at + KSLOT.KEY, 0);
    bus.poke32(at + KSLOT.STATE, JobState.Free);
    if (j.net) {
      bus.poke32(NICA + NICK.JOBS, Math.max(0, bus.load32(NICA + NICK.JOBS) - 1)); // the NIC driver counts the network jobs in the table
    }
  }
}

/** The kernel does not have the job any more, and the copies of its segments that a sender's timeouts left behind do not open a slot for it again. */
function dropQueued(g: Game, keyId: number): void {
  g.freeKernelSlot(keyId);
  g.wireQ = g.wireQ.filter((s) => s.seg.key !== keyId);
  g.nic.forget(keyId);
}

/**
 * The offer `keyId` was declined. A kernel may have it all the same: the sender gave the download up (`abandonDownload`) while the machine was busy with a long job, and the kernel then found the
 * whole job in its ring. Such a copy is taken out of the queue; one that runs already ends, and nobody waits for its result (`wireSend`).
 */
export function dropOrphans(this: Game, keyId: number): void {
  for (const g of this.biz.machines) {
    if (g.kernelJobs().some((j) => j.key === keyId && j.state === JobState.Queued)) {
      dropQueued(g, keyId);
    }
  }
}

/** Why a job on the drive cannot be taken back now, or null. */
function heldWhy(g: Game, keyId: number): string | null {
  if (g.uploads.some((t) => t.key.id === keyId)) {
    return 'uploading: the result is being sent';
  }
  const state = g.kernelJobs().find((j) => j.key === keyId)?.state;
  if (state === JobState.Running) {
    return 'running: the job is being run';
  }
  if (state === JobState.Result || state === JobState.Sending) {
    return 'result ready: it is being delivered';
  }
  if (state === JobState.Receiving || g.restores.some((t) => t.key.id === keyId)) {
    return 'reading back: the OS is reading the job from the drive after a start';
  }
  return null;
}

/**
 * Take back a job that waits on this machine's drive, queued or not yet known to the kernel. It never runs here, and its place in the queue is free at once. The caller has the key
 * then and says what becomes of it: nothing here touches the money, the reputation or the log. Refused, with nothing changed, when the job runs or has run, or is on its way in.
 */
export function giveUpJob(this: Game, keyId: number): Result<{ key: Key }> {
  const key = this.spool.find((k) => k.id === keyId);
  if (!key) {
    return { ok: false, reason: `no job ${keyId} on the drive` };
  }
  const why = heldWhy(this, keyId);
  if (why !== null) {
    return { ok: false, reason: why };
  }
  dropQueued(this, keyId);
  this.spool = this.spool.filter((k) => k !== key);
  return { ok: true, key };
}

/** The OS is gone: its spooled jobs go back to the offers unserved. */
export function returnSpool(this: Game): void {
  for (const k of this.spool) {
    this.offersQ.giveBack(k);
  }
  this.spool = [];
}
