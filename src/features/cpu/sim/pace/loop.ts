// A thread that goes round in a loop and changes nothing waits for something: the kernel for work, a program for a card or for another thread. It does the same
// until something else changes, so it may sleep some rounds.

import { INTC_BASE, INTC_SIZE } from '@/core/sim/memmap';
import type { Core } from '../core';
import { mix } from '../engines/spin';

/** Cycles that a waiting thread sleeps: at first the least, then a 16th of the time that it has slept, so that it wakes at most so much too late. */
const LEAST = 8;
const MOST = 160;
const PART = 16;
/** Jumps back after which another one is taken as the head of the loop. */
const LOOK = 64;

export class LoopWatch {
  /** The head of the loop, and the registers and the interrupt state there the last time. */
  private head = -1;
  private key = 0;
  private jumps = 0;
  /** The sum of all changes in memory since the head: 0 when every word is as it was. */
  private changed = 0;
  private asleep = 0;
  /** What it slept in this loop. */
  private slept = 0;
  /** `IntcHub.version` when it went to sleep: an interrupt wakes it. */
  private version = 0;

  constructor(private readonly core: Core) {}

  /** Something came from outside: it is awake. */
  stir(): void {
    this.asleep = 0;
    this.head = -1;
  }

  /** Whether the thread sleeps through these cycles. */
  sleeps(cycles: number): boolean {
    if (this.asleep <= 0) {
      return false;
    }
    if (this.version !== this.core.intc.hub.version) {
      this.asleep = 0;
      return false;
    }
    this.asleep -= cycles;
    return true;
  }

  /** The cycles that it sleeps still, if no interrupt comes. */
  get rest(): number {
    return this.version === this.core.intc.hub.version ? this.asleep : 0;
  }

  /** A store: by how much it changed its word of RAM, or null for a device. */
  wrote(addr: number, by: number | null): void {
    if (by === null) {
      if (addr < INTC_BASE || addr >= INTC_BASE + INTC_SIZE) {
        this.head = -1;
      }
    } else if (by !== 0) {
      this.changed += by * (addr | 3);
    }
  }

  /** The thread jumped back to `pc`: true when it has been here before and all is as it was, so that it goes to sleep. */
  again(pc: number): boolean {
    if (pc !== this.head) {
      if (this.head < 0 || ++this.jumps > LOOK) {
        this.start(pc);
      }
      return false;
    }
    const key = this.keyNow();
    if (key !== this.key || this.changed !== 0) {
      this.start(pc);
      return false;
    }
    this.asleep = Math.min(MOST, Math.max(LEAST, Math.floor(this.slept / PART)));
    this.slept += this.asleep;
    this.version = this.core.intc.hub.version;
    return true;
  }

  private start(pc: number): void {
    this.head = pc;
    this.key = this.keyNow();
    this.jumps = 0;
    this.slept = 0;
    this.changed = 0;
  }

  private keyNow(): number {
    const { regs, intc } = this.core;
    let h = mix(mix(intc.pending, intc.mask), intc.ie ? 1 : 0);
    for (const x of regs) {
      h = mix(h, x);
    }
    return h;
  }
}
