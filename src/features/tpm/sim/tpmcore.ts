import { TpmCmd, TpmFault } from '@/core/sim/memmap';
import type { Bus } from '@/core/sim/hw/bus';
import type { Prng } from '@/core/sim/prng';
import { TpmGuard } from './tpmguard';
import { TPM_KEYS_SHOWN, TPM_LOG, wordHash } from './tpmtypes';
import type * as tpmtypes from './tpmtypes';

// The state of the TPM module (tpm.ts): its registers, protected mode, the sealed values, the command log and the view of them.

type TpmConfig = tpmtypes.TpmConfig;

const locality = (space: number): tpmtypes.TpmLocality => ({
  space,
  arg0: 0,
  arg1: 0,
  result: 0,
  fault: TpmFault.None,
  done: false,
  error: false,
  cmd: 0,
  core: 0,
});

export class TpmCore extends TpmGuard {
  protected cfg: TpmConfig | null = null;
  protected phase: tpmtypes.TpmPhase = 'idle';
  protected wait = 0;
  protected span = 0;
  protected worked = 0;
  protected measured: number[] = [];
  private seq = 0;
  private log: tpmtypes.TpmLogEntry[] = [];
  /** The program whose command runs or ran last. */
  protected at: tpmtypes.TpmLocality = locality(-1);
  /** That command. */
  protected cmd = 0;
  /** Every program that has used the module since the reset, by address space. */
  protected readonly localities = new Map<number, tpmtypes.TpmLocality>();
  protected readonly sealed = new Map<number, number>();
  /** Totals since power-on, for the stats and the tests. */
  commands = 0;
  measuredWords = 0;

  /** `instant`: commands finish at once, with no hop, work time or bus guard (the reference interpreter's fake TPM). */
  // oxlint-disable-next-line eslint/max-params -- the machine, the reference interpreter and the tests build the module positionally
  constructor(
    bus: Bus | null,
    protected readonly ram: Uint8Array,
    protected readonly prng: Prng,
    readonly instant = false,
  ) {
    super(bus);
  }

  protected surcharge(): number {
    return this.cfg?.surcharge ?? 0;
  }

  protected deny(): void {
    const l = this.locality();
    l.error = true;
    l.fault = TpmFault.Violation;
  }

  /** The registers of the program that makes the access now. */
  protected locality(): tpmtypes.TpmLocality {
    const space = this.bus?.space() ?? -1;
    let l = this.localities.get(space);
    if (!l) {
      l = locality(space);
      this.localities.set(space, l);
    }
    return l;
  }

  /** Put a module on the header (or take it out with null). */
  configure(cfg: TpmConfig | null): void {
    if (cfg === this.cfg) {
      return;
    }
    const same =
      cfg !== null &&
      this.cfg !== null &&
      cfg.measureTicks === this.cfg.measureTicks &&
      cfg.attestTicks === this.cfg.attestTicks &&
      cfg.surcharge === this.cfg.surcharge;
    if (same) {
      return;
    }
    this.cfg = cfg;
    if (!cfg) {
      this.sealed.clear();
    }
    this.reset();
  }

  /** Power-on reset: no command in flight, protected mode off. Sealed values survive (they live in the module). */
  reset(): void {
    this.phase = 'idle';
    this.wait = 0;
    this.span = 0;
    this.worked = 0;
    this.measured = [];
    this.log = [];
    this.cmd = 0;
    this.at = locality(-1);
    this.localities.clear();
    this.resetGuard();
  }

  /** The module as the board view draws it, or null without a module. */
  view(): tpmtypes.TpmView | null {
    const { cfg } = this;
    if (!cfg) {
      return null;
    }
    const work = this.phase === 'work' && this.cmd === TpmCmd.Measure;
    // the hash so far: the words the module has read at `measureTicks` a word
    const hashed = work
      ? Math.min(this.measured.length, Math.floor((this.span - this.wait) / Math.max(1, cfg.measureTicks)))
      : 0;
    return {
      phase: this.phase,
      cmd: this.cmd,
      arg0: this.at.arg0,
      arg1: this.at.arg1,
      result: this.at.result,
      fault: this.at.fault,
      busy: this.phase !== 'idle',
      error: this.at.error,
      done: this.at.done,
      wait: this.wait,
      span: this.span,
      range: this.guardedRange(),
      hashed,
      partial: hashed > 0 ? wordHash(this.measured.slice(0, hashed)) : 0,
      sealed: [...this.sealed].slice(-TPM_KEYS_SHOWN).map(([handle, value]) => ({ handle, value })),
      log: this.log.map((e) => ({ ...e })),
      commands: this.commands,
      measuredWords: this.measuredWords,
      guardedAccesses: this.guardedAccesses,
      lastViolation: this.lastViolation,
      measureTicks: cfg.measureTicks,
      attestTicks: cfg.attestTicks,
      surcharge: cfg.surcharge,
      ramBytes: this.ram.length,
    };
  }

  protected note(ticks: number, cmd = this.cmd, { arg0, arg1, result, fault } = this.at): void {
    this.log.push({ seq: ++this.seq, cmd, arg0, arg1, result, fault, ticks });
    if (this.log.length > TPM_LOG) {
      this.log.shift();
    }
  }

  get present(): boolean {
    return this.cfg !== null;
  }

  get isBusy(): boolean {
    return this.phase !== 'idle';
  }
}
