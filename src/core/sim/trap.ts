// What stops a core between two instructions: an interrupt or a fault that the kernel has to see.

import { KERNEL_FAULT } from './memmap';
import type { Engine } from './engine';

type Core = NonNullable<Engine['activeCore']>;

/**
 * An interrupt for core `c` if the engine is between instructions (otherwise stop fetching so it gets there), and the jump to the kernel's fault handler after
 * a write to protected memory or an instruction that cannot be done (the OS ends the job). `draining` is a parked core finishing what it has in flight: it takes neither.
 */
export function trap(e: Engine, c: Core, draining: boolean): void {
  const { intc, mpu, mmu } = c;
  // (the fault goes first: a handler started now would come back to a job that is over)
  if (!draining && !mpu.tripped && e.drained !== undefined && e.holdFetch && e.redirect) {
    const line = intc.next();
    if (line < 0) {
      e.holdFetch(false);
      c.irqWait = 0;
    } else if (e.drained) {
      intc.enter(line, e.pc, c.irqWait);
      e.note?.({ kind: 8, a: line, b: e.pc, c: intc.vector }); // Ev.Irq
      mmu.enterKernel(); // the handler runs on physical addresses
      e.redirect(intc.vector);
      e.holdFetch(false);
      c.irqWait = 0;
    } else {
      e.holdFetch(true);
      c.irqWait++;
    }
  }
  // A job wrote to protected memory, or ran an instruction that cannot be done: stop fetching until the pipeline is empty, then send the CPU to the kernel's fault handler (the OS ends the job).
  if (mpu.tripped && e.drained !== undefined && e.holdFetch && e.redirect) {
    if (e.drained) {
      mpu.tripped = false;
      mpu.enabled = false;
      e.redirect(KERNEL_FAULT);
      e.holdFetch(false);
    } else {
      e.holdFetch(true);
    }
  }
}
