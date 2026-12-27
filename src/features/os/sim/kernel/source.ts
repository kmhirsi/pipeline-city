// The kernel's source for each OS tier. Its code is in the source.*.ts files, in the order it is emitted.

import { KSLOT_BYTES, PAGED_TABLES } from '@/core/sim/memmap';
import { jobTableFor, kdataEndFor } from './layout';
import { jobTableWalk } from './shared';
import { bootLastAsm, kEntryAsm, kpollAsm } from './source.boot';
import { findSlotAsm, kflashAsm, kicopyAsm, kioutAsm } from './source.ingest';
import { krunAsm } from './source.run';
import type { SourceCtx, SourceOpts } from './types';

/** The options of `kernelSource` and the places that follow from them. */
const sourceCtx = (o: SourceOpts): SourceCtx => {
  const { paged, pre, smp } = o;
  /** Where the job table is and where it ends: the tiers with a frame map (OS 3 and up) keep it above the frame map (`JT_BASE`), the others at `KDATA_BASE`. */
  const tier = 1 + Number(paged) + Number(pre); // the preemptive kernels are paged too
  const table = jobTableFor(tier);
  const KEND = kdataEndFor(tier, smp);
  return {
    ...o,
    jt: jobTableWalk(pre),
    KD: table.base,
    JT_END: table.base + table.slots * KSLOT_BYTES,
    TBL: PAGED_TABLES,
    KEND,
    KEND_PAGE: (KEND + 255) & ~255,
    smp2: smp && !pre, // core 1 of the multicore OS 2
  };
};

/** The kernel's source: `paged` is OS 2, which gives each program an address space (docs/VM.md) instead of guarding the OS with the memory protection unit. */
export function kernelSource(o: SourceOpts): string {
  const ctx = sourceCtx(o);
  return [
    ...kEntryAsm(ctx),
    ...kpollAsm(ctx),
    ...krunAsm(ctx),
    ...kflashAsm(ctx),
    ...kicopyAsm(ctx),
    ...kioutAsm(ctx),
    ...findSlotAsm(ctx),
    ...bootLastAsm(ctx),
  ].join('\n');
}
