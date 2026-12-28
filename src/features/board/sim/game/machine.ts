// Game feature: the running machine. The power button, clock rates, faults and the fans.
// Cold boot, phases and the base tick live in machineBoot.ts and machineTick.ts. Every export is a `Game` method (see game.ts).

// Game feature: the running machine. The power button, cold boot, the phase it is in, the clock rates and the base tick
// that steps it all. Every export is a `Game` method (see game.ts).

import { applyRates, bootCheck, clockToRate, fanPowerOf, findDevices, installedSupplies, isServer } from '..';
import type * as boardSimTypes from '..';
import { cpuShape } from '../sockets';
import { PchPhase } from '@/core/sim/memmap';
import type { Game } from '@/worker/game/game';
import type { Result } from '@/worker/game/types';

/**
 * The power button. Off to on: needs a PSU with the 24-pin ATX cable connected, otherwise nothing happens (refused
 * with a reason). Then the PCH runs its self-test (POST): without a CPU, cooler, CPU power (8-pin) or RAM the machine
 * stops in phase "error" with the message on the monitor (a POST error, not a refusal). Powered in any phase (posting,
 * running, halted, error) it is a hard power-off at once: a job in progress is lost, its key stays plugged and the job
 * restarts at the next boot. Clears a PSU trip.
 */
export function powerButton(this: Game): Result<{ powered: boolean }> {
  if (this.powered) {
    const phase = this.currentPhase();
    if (
      this.plugged &&
      !this.plugged.done &&
      !this.os &&
      (phase === 'loading' || phase === 'running' || phase === 'writing')
    ) {
      this.plugged.attempts++;
      this.note('fault', `hard power-off: the job on key ${this.plugged.id} is lost (it restarts at the next boot)`);
    }
    this.powered = false;
    this.postError = null;
    this.machine.engine = null;
    for (const p of this.ports) {
      p.cutPower(); // a write in flight tears: the drive is dirty
    }
    this.mounts.clear();
    this.pch.powerOff();
    this.machine.display.clear();
    this.thermal.powerCycle();
    this.loseRam();
    this.note('power', 'powered off');
    return { ok: true, powered: false };
  }
  this.startsIn = 0; // (a press in the moment of a swap starts it at once)
  if (this.cutReason() !== null && this.biz.site.power.waiting.delete(this.id)) {
    this.note('power', 'stays off when the power is back');
    return { ok: true, powered: false };
  }
  const block = this.startBlock();
  if (block !== null) {
    return { ok: false, reason: block };
  }
  this.formatBlank();
  this.powered = true;
  this.note('power', 'powered on');
  this.coldBoot();
  return { ok: true, powered: true };
}

/** Why a press on the power button of a machine that is off would do nothing, or null. */
export function startBlock(this: Game): string | null {
  const cut = this.cutReason();
  if (cut !== null) {
    return `no power: ${cut}`;
  }
  if (this.fedBays()?.size === 0 && installedSupplies(this.board).length > 0) {
    return 'no power: no supply has power at its cord';
  }
  const { noPower } = bootCheck(this.board, this.cables);
  return noPower === null ? null : `no power: ${noPower}`;
}

/** Clear a PSU hard trip and reboot (the player flips the switch). */
export function powerCycle(this: Game): void {
  this.thermal.powerCycle();
  if (this.powered) {
    this.coldBoot();
  }
}

function allBurnt(g: Game, kind: 'cpu' | 'psu'): boolean {
  const fitted = findDevices(g.board, kind);
  return fitted.length > 0 && fitted.every((d) => d.burnt === true);
}

/** Why a powered machine is stopped (PSU trip, burnt CPU), or null. */
export function fault(this: Game): string | null {
  if (!this.powered) {
    return null;
  }
  if (this.halt !== null) {
    return this.halt;
  }
  if (this.board.burnt === true) {
    return 'board dead: replace the board';
  }
  if (this.thermal.power.tripped) {
    return 'the PSU overloaded and tripped (power cycle to reset)';
  }
  // (a server runs on with one good processor of its two, and one good supply)
  if (allBurnt(this, 'cpu')) {
    return 'the CPU burnt out';
  }
  if (allBurnt(this, 'psu')) {
    return 'the PSU burnt out';
  }
  const { os } = this;
  if (os && this.pch.osMode && this.osDrive(os.deviceId)?.burnt === true) {
    return 'the OS drive burnt out';
  }
  return null;
}

/** Does a picture reach the desk's monitor: its video cable is in the board, or in a card that works? */
export function monitorLive(this: Game): boolean {
  return this.cables['video'] === true && (this.video === 'board' || this.videoCard() !== null);
}

/** Does what the machine prints arrive somewhere: on the desk's monitor, or in a server's management controller? The OS reads the results of its programs there. */
export function consoleLive(this: Game): boolean {
  return isServer(this.board) || this.monitorLive();
}

/** Which fans turn, by the board and its cables (`fanPowerOf`). */
export function fanPower(this: Game): boardSimTypes.FanPower {
  return fanPowerOf(this.board, this.cables);
}

/** The machine's draw on the wall this tick (the parts' and the monitor's, and what a server's supplies lose) added to the energy meter. */
export function meterWall(this: Game): void {
  const p = this.thermal.power;
  this.wallW = this.powered && !p.off ? (p.wallW ?? p.totalW) : 0;
  this.wattTicks += this.wallW;
}

/** Set the CPU and display domain rates from the board, then scale by cpuCyclesPerClock and the firmware boost. */
export function syncRates(this: Game, useThermal: boolean): void {
  applyRates(this.board, this.machine, useThermal ? this.thermal : undefined);
  this.syncSetRates(useThermal);
  // The NIC steps on its own fixed clock while the uplink port works (a dead card or no cable: it stands still).
  if (this.machine.clock.hasDomain('nic')) {
    this.machine.clock.setRate('nic', clockToRate(this.portInfo().mbps > 0 ? 1 : 0));
  }
  for (const name of this.rateDomains) {
    const r = this.machine.clock.getRate(name);
    this.baseRates.set(name, r);
  }
  this.applyBoost();
}

/** The phases of the boot ROM, and the ones in which the kernel works for itself. */
const FIRMWARE: ReadonlySet<number> = new Set([PchPhase.Posting, PchPhase.Loading, PchPhase.Writing]);
const KERNEL: ReadonlySet<number> = new Set([PchPhase.OsIdle, PchPhase.OsIngest, PchPhase.OsLoad, PchPhase.OsFlash]);

/** How many times faster than its cycles a clock the machine runs now. */
function boostOf(g: Game): number {
  const { phase } = g.pch,
    { osBootBoost, firmwareBoost, serverRate } = g.cfg;
  if (phase === PchPhase.OsBoot) {
    return osBootBoost;
  }
  if (g.kind === 'server' && (phase === PchPhase.OsRun || KERNEL.has(phase))) {
    return serverRate.base + serverRate.core * cpuShape(g.board).cores;
  }
  // The kernel still has the blocks of the key it has just copied. A job from the network it reads at the pace of the drive, and so it does in the sandbox:
  // there a score must show what a drive is worth.
  if (phase === PchPhase.OsLoad && (g.plugged === null || g.sandbox || !g.cfg.keyLoadBoosted)) {
    return 1;
  }
  return FIRMWARE.has(phase) || KERNEL.has(phase) ? firmwareBoost : 1;
}

/**
 * Scale the domain rates: cpuCyclesPerClock always, and the firmware boost while the boot ROM runs its own phases (POST,
 * loading the key, writing the result, loading the OS kernel, and the kernel's own idle, ingest, load and flash work). Also called the moment the phase register is written, so a
 * job runs unboosted from its first instruction. A server whose OS is up has one steady rate in the place of it.
 */
export function applyBoost(this: Game): void {
  const boost = boostOf(this),
    spare = 1 - this.balancerTime(); // (the load balancer runs beside the jobs, on the same cores)
  for (const [name, r] of this.baseRates) {
    const mul = Math.round(r.mul * this.cfg.cpuCyclesPerClock * boost);
    this.machine.clock.setRate(name, { mul: name === 'cpu' && spare < 1 ? Math.round(mul * spare) : mul, div: r.div });
  }
}

/** The CPU engine's cycle counter (0 without an engine). */
export function cycleNow(this: Game): number {
  return this.machine.engine?.cycle ?? 0;
}

/**
 * Debug stepping (the paused game's "step" buttons): run only the machine for `cycles` CPU cycles, in sub-ticks, so the event log and the die show every cycle.
 * The game's per-tick bookkeeping (arrivals, thermals, the economy) waits for the next whole tick. Returns the cycles run.
 */
export function stepCycles(this: Game, cycles: number): number {
  const e = this.machine.engine;
  const n = Math.max(1, Math.min(100_000, Math.floor(cycles)));
  if (
    !e ||
    !this.powered ||
    this.postError ||
    this.bootDelay > 0 ||
    this.mountTicksLeft() > 0 ||
    this.fault() !== null
  ) {
    return 0;
  }
  const start = e.cycle,
    target = start + n;
  for (let guard = 0; e.cycle < target && !e.halted && guard < 4_000_000; guard++) {
    this.machine.clock.advance(1);
  }
  this.trackPages();
  this.checkFaults();
  return e.cycle - start;
}

/** Advance one base tick: key arrivals, run the machine if it is on, thermal step, clock rates. */
