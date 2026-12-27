// The TPM as a memory-mapped device on the board's header (docs/ACCEL.md "TPM"). A command goes in the registers (ARG0, ARG1, CMD),
// the CPU polls STATUS and reads RESULT. The module is slow on purpose: a command crosses the header in TPM_HOP_TICKS each way, and
// `measure` costs measureTicks per word read through the bus.
//
//   Measure    hash ARG1 words of RAM from ARG0 (the same word hash as the checksum kernel) -> RESULT
//   Attest     a quote: the machine PRNG's next word xor the nonce ARG0 -> RESULT (the PRNG is used for nothing else, so runs stay deterministic)
//   Seal       keep the value ARG1 under the key handle ARG0
//   Unseal     RESULT = the value sealed under ARG0 (FAULT NoSuchKey if none)
//   Protect    protected mode over the RAM byte range [ARG0, ARG0 + 4 * ARG1): any RAM access outside it is refused (reads give 0, writes
//              are dropped) and kills the job (`takeViolation`), and every RAM access inside it costs `surcharge` extra CPU cycles
//   Unprotect  leave protected mode

import {
  TPM_BASE,
  TPM_HOP_TICKS,
  TPM_REG,
  TPM_SEAL_TICKS,
  TPM_SIZE,
  TpmCmd,
  TpmFault,
  TpmStatus,
} from '@/core/sim/memmap';
import type { Rate } from '@/core/sim/hw/clock';
import type { Device } from '@/core/sim/hw/device';
import { must } from '../../cpu/sim/must';
import { TpmCore } from './tpmcore';
import { wordHash } from './tpmtypes';
import type * as tpmtypes from './tpmtypes';

export { TPM_KEYS_SHOWN, wordHash } from './tpmtypes';
export type { TpmConfig, TpmLogEntry, TpmView } from './tpmtypes';

export class TpmPort extends TpmCore implements Device {
  readonly name = 'tpm';
  readonly base = TPM_BASE;
  readonly size = TPM_SIZE;
  /** Starts stopped; the game runs it on a fixed slow clock while a module is installed. */
  readonly clock: Rate = { mul: 0, div: 1 };
  /** The bytes of `TPM_REG.CLOSE` written so far. */
  private closing = 0;

  read(off: number): number {
    return (this.word(off & ~3) >>> (8 * (off & 3))) & 0xff;
  }

  /** The register at the word offset `reg` (0 for one that cannot be read). */
  private word(reg: number): number {
    const l = this.locality();
    switch (reg) {
      case TPM_REG.STATUS: {
        return (
          (l.cmd === 0 ? 0 : TpmStatus.Busy) |
          (l.error ? TpmStatus.Error : 0) |
          (this.cfg ? TpmStatus.Present : 0) |
          (l.done ? TpmStatus.Done : 0) |
          (this.isProtected ? TpmStatus.Protected : 0)
        );
      }
      case TPM_REG.ARG0: {
        return l.arg0;
      }
      case TPM_REG.ARG1: {
        return l.arg1;
      }
      case TPM_REG.RESULT: {
        return l.result;
      }
      case TPM_REG.FAULT: {
        return l.fault;
      }
      default: {
        return 0;
      }
    }
  }

  write(off: number, val: number): void {
    const reg = off & ~3,
      sh = 8 * (off & 3);
    const put = (old: number): number => ((old & ~(0xff << sh)) | ((val & 0xff) << sh)) >>> 0;
    if (reg === TPM_REG.CLOSE) {
      this.closing = put(this.closing);
      if (sh === 24) {
        this.close(this.closing === 0xff_ff_ff_ff ? -1 : this.closing);
      }
      return;
    }
    const l = this.locality();
    if (reg === TPM_REG.ARG0) {
      l.arg0 = put(l.arg0);
    } else if (reg === TPM_REG.ARG1) {
      l.arg1 = put(l.arg1);
    } else if (reg === TPM_REG.CMD && off === reg) {
      this.start(l, val & 0xff);
    } // fires on the low byte, after the arguments have landed
  }

  private start(l: tpmtypes.TpmLocality, cmd: number): void {
    if (!this.cfg || l.cmd !== 0 || cmd < TpmCmd.Measure || cmd > TpmCmd.Unprotect) {
      this.refuse(l, TpmFault.BadCommand, cmd);
      return;
    }
    if (cmd === TpmCmd.Measure || cmd === TpmCmd.Protect) {
      const bytes = l.arg1 * 4;
      if (l.arg0 % 4 !== 0 || l.arg1 === 0 || l.arg0 + bytes > this.ram.length) {
        this.refuse(l, TpmFault.BadRange, cmd);
        return;
      }
    }
    l.error = false;
    l.done = false;
    l.fault = TpmFault.None;
    l.cmd = cmd;
    this.commands++;
    if (this.instant) {
      this.take(l);
      this.execute();
      this.finish();
    } else if (this.phase === 'idle') {
      this.take(l);
    } // else it waits for the command of another program (`tick`)
  }

  /** Start the command of program `l`. */
  private take(l: tpmtypes.TpmLocality): void {
    this.at = l;
    this.cmd = l.cmd;
    if (!this.instant) {
      this.phase = 'in';
      this.countDown(TPM_HOP_TICKS);
    }
  }

  private finish(): void {
    this.at.cmd = 0;
    this.at.done = true;
  }

  /** Start a phase of `ticks` module ticks. */
  private countDown(ticks: number): void {
    this.wait = ticks;
    this.span = ticks;
  }

  private refuse(l: tpmtypes.TpmLocality, code: number, cmd: number): void {
    l.error = true;
    l.fault = code;
    if (this.phase === 'idle') {
      this.at = l; // (the view shows it)
    }
    if (this.cfg && !this.instant) {
      this.note(0, cmd, l);
    }
  }

  /** The command's effect. Returns the module ticks it takes. */
  private execute(): number {
    const cfg = must(this.cfg, 'tpm config'),
      { at } = this;
    switch (this.cmd) {
      case TpmCmd.Measure: {
        const words: number[] = [];
        for (let k = 0; k < at.arg1; k++) {
          words.push(this.wordAt(at.arg0 + 4 * k));
        }
        at.result = wordHash(words);
        this.measured = words;
        this.measuredWords += at.arg1;
        return cfg.measureTicks * at.arg1;
      }
      case TpmCmd.Attest: {
        at.result = (this.prng.nextU32() ^ at.arg0) >>> 0;
        return cfg.attestTicks;
      }
      case TpmCmd.Seal: {
        this.sealed.set(at.arg0, at.arg1);
        return TPM_SEAL_TICKS;
      }
      case TpmCmd.Unseal: {
        const v = this.sealed.get(at.arg0);
        if (v === undefined) {
          at.error = true;
          at.fault = TpmFault.NoSuchKey;
        } else {
          at.result = v;
        }
        return TPM_SEAL_TICKS;
      }
      case TpmCmd.Protect: {
        this.enterProtected({ lo: at.arg0, hi: at.arg0 + 4 * at.arg1 }, { space: at.space, watch: !this.instant });
        return 1;
      }
      default: {
        // Unprotect
        if (at.space === this.protectedSpace) {
          this.leaveProtected();
        }
        return 1;
      }
    }
  }

  /** One word of RAM at `addr`: virtual through the page table of the program that gave the command in a paged space (its core may run another by now; an unmapped word reads 0), else physical. */
  private wordAt(addr: number): number {
    if (this.at.space !== -1 && this.bus?.translate) {
      const pa = this.bus.translate(this.at.space, addr);
      return pa < 0 ? 0 : this.physWord(pa);
    }
    return this.physWord(addr);
  }

  private physWord(addr: number): number {
    const byte = (k: number): number => this.ram[addr + k] ?? 0;
    return (byte(0) | (byte(1) << 8) | (byte(2) << 16) | (byte(3) << 24)) >>> 0;
  }

  get resting(): boolean {
    return this.phase === 'idle';
  }

  tick(): void {
    if (this.phase === 'idle' || --this.wait > 0) {
      return;
    }
    if (this.phase === 'in') {
      this.worked = this.execute();
      this.countDown(Math.max(1, this.worked));
      this.phase = 'work';
    } else if (this.phase === 'work') {
      this.phase = 'out';
      this.countDown(TPM_HOP_TICKS);
    } else {
      this.phase = 'idle';
      this.finish();
      this.countDown(0);
      this.note(this.worked);
      this.takeNext();
    }
  }

  /** The command of another program that waits for the module, if there is one. */
  private takeNext(): void {
    const next = [...this.localities.values()].find((l) => l.cmd !== 0);
    if (next) {
      this.take(next);
    }
  }

  /** The OS has ended the program of address space `space` (`TPM_REG.CLOSE`): the next one there finds the module as new. */
  private close(space: number): void {
    const l = this.localities.get(space);
    if (!l) {
      return;
    }
    this.localities.delete(space);
    if (this.protectedSpace === space) {
      this.leaveProtected();
    }
    if (this.phase !== 'idle' && this.at === l) {
      this.phase = 'idle';
      l.cmd = 0;
      this.countDown(0);
      this.takeNext();
    }
  }
}
