// What the part swaps ask of the machine and do to it (`partsSwap.ts`): plain functions, not `Game` methods.

import { boardFromJson, boardToJson, getSpec } from '..';
import { fansOut } from '../alerts/setup';
import { JobState, OS_HEADER, OS_HEADER_BASE } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import type { FitPart } from './partsSwap';

/** Runs `fit` and plugs the cable of each fan that it brought: a button has no hand to do it. In the first build the player plugs them. */
export function plugFans<T>(g: Game, fit: () => T): T {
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

/** The states of a job that a power-off would make the kernel do again. A job that waits is on the drive or on its key: the next boot reads it back. */
export const WORK_AT_RISK: ReadonlySet<number> = new Set([JobState.Running, JobState.Result, JobState.Sending]);

/** Does this machine wait to change something: its parts, or how its drives and its OS are set up? */
export const isWaiting = (g: Game): boolean => g.pendingSwaps.length > 0 || g.setUpWaits !== null;

/** Does this machine wait to take this item of Parts? */
export const waitsFor = (g: Game, invId: string): boolean =>
  g.pendingSwaps.some((p) => p.invId === invId) || g.setUpWaits?.os?.invId === invId;

/** While a part waits, the kernel starts no job: it reads its program slots from the boot header at each start. With clients online its queue is never empty, so the part would wait for ever. */
export function holdKernel(g: Game, hold: boolean): void {
  if (g.os && g.powered && g.pch.osMode && !g.postError) {
    const slots = hold ? 0 : g.osProgramSlots(g.os.spec);
    g.machine.bus.poke32(OS_HEADER_BASE + 4 * OS_HEADER.PROGRAM_SLOTS, slots);
  }
}

/** Must a part that waits go on waiting: for a job at work, or for a write that a power-off would tear? */
export function swapMustWait(g: Game): boolean {
  if (!g.powered) {
    return false;
  }
  if (!g.os) {
    return g.jobInFlight();
  }
  return g.kernelJobs().some((j) => WORK_AT_RISK.has(j.state)) || g.ports.some((p) => p.writing());
}

/** Why the drive that this one takes the place of must stay: it has the files of clients, or the OS. Null: nothing stops it. Asked before the machine goes off for the swap. */
export function dataBlock(g: Game, { invId, slotId }: FitPart): string | null {
  const specId = g.inventory.find((i) => i.id === invId)?.spec ?? '';
  if (getSpec(specId)?.kind !== 'storage') {
    return null;
  }
  const r = g.placeInto({ board: boardFromJson(boardToJson(g.board)), specId, slotId });
  return r.ok ? null : r.reason;
}
