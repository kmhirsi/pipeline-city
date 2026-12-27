// Game feature: what goes wrong in memory. Bit flips, and the jobs the OS kills for a fault. Every export is a `Game` method (see game.ts).

import { must } from '../../cpu/sim/must';
import { VmFault } from '@/core/sim/memmap';
import { KFAULTS, KFAULT_LATE } from '../../os/sim';
import type { Game } from '@/worker/game/game';

/** A cosmic ray: at the economy's rate a bit flips in memory the running job uses. ECC memory corrects it; plain memory keeps it. */
export function memoryFlips(this: Game): void {
  const rate = this.cfg.memoryFlipRate;
  if (rate <= 0 || this.flipRng.nextU32() / 4_294_967_296 >= rate) {
    return;
  }
  const regions = this.ramRegions(this.kernelJobs()).filter((r) => r.kind === 'app' || r.kind === 'work');
  if (regions.length === 0) {
    return;
  }
  const r = must(regions[this.flipRng.nextU32() % regions.length], 'region');
  const addr = r.lo + (this.flipRng.nextU32() % (r.hi - r.lo)),
    bit = this.flipRng.nextU32() & 7;
  if (this.eccInstalled()) {
    this.eccCorrected++;
    this.note('ecc', `ECC corrected a flipped bit at 0x${addr.toString(16)}`);
  } else {
    this.machine.ram[addr] = (this.machine.ram[addr] ?? 0) ^ (1 << bit);
    this.bitFlips++;
    this.note('fault', `a bit flipped in memory at 0x${addr.toString(16)}: no ECC`);
  }
}

/** What a killed job did, by the cause its protection unit recorded (`VmFault`). */
function misdeed(cause: number, paged: boolean): string {
  if (cause === VmFault.Illegal) {
    return 'ran an illegal instruction';
  }
  if (cause === VmFault.Bus) {
    return 'used a bad address';
  }
  return paged ? 'touched memory it has no right to' : 'wrote to protected memory';
}

/** A fault is the OS killing a job that broke a rule: counted and logged; the kernel has already ended the job. */
export function checkFaults(this: Game): void {
  if (!this.powered || !this.pch.osMode) {
    this.mpuSeen = 0;
    return;
  }
  const killed = this.machine.bus.load32(KFAULTS); // the kernel counts the jobs it kills, and apart those that ran past their limit
  if (killed < this.mpuSeen) {
    this.mpuSeen = 0;
  }
  if (killed % KFAULT_LATE === this.mpuSeen % KFAULT_LATE) {
    return; // (for a job past its limit the kernel writes the time-out first and the kill a moment later: it is read with the kill)
  }
  const late = Math.floor(killed / KFAULT_LATE) > Math.floor(this.mpuSeen / KFAULT_LATE);
  this.mpuSeen = killed;
  this.faults++;
  const job = this.claimKey >= 0 ? `job on key ${this.claimKey}` : 'a job';
  if (late) {
    this.note('fault', `timeout: ${job} ran far past its expected time and was killed by the OS`);
    return;
  }
  const paged = (this.os?.spec.tier ?? 1) >= 2,
    { cause, faultAddr } = paged ? this.machine.mmu : this.machine.mpu;
  this.note(
    'fault',
    `memory fault: ${job} ${misdeed(cause, paged)} at 0x${faultAddr.toString(16)} and was killed by the OS`,
  );
}
