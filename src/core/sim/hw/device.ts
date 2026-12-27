import type { DomainWork, Rate } from './clock';

/** A memory-mapped device. Access is byte-granular; addr is an offset from `base`. */
export interface Device {
  readonly name: string;
  readonly base: number;
  readonly size: number;
  read: (addr: number) => number;
  write: (addr: number, val: number) => void;
  /** Called once per tick of the device's own clock domain (named after the device). */
  tick: () => void;
  /** True while `tick` would change nothing: the clock counts the device's ticks and does not call it, until the CPU writes to it. Omit for a device that needs each tick. */
  readonly resting?: boolean;
  /** Told of the ticks that went by while it rested. */
  skipped?: (ticks: number) => void;
  /** Clock settings; omit for a passive device. */
  readonly clock?: Rate;
  /** A device that one program at a time may use (a card): the address space (its level 1 table) that has it, 0 for none. Omit for a device any program may touch. */
  readonly owner?: number;
}

/** What the clock domain of a device does. */
export const workOf = (d: Device): DomainWork => ({
  onTick: () => {
    d.tick();
  },
  resting: () => d.resting === true,
  onSkipped: (n) => d.skipped?.(n),
});

/** Plain byte storage mapped at a range (e.g. status registers). */
export class RamDevice implements Device {
  readonly bytes: Uint8Array;
  constructor(
    readonly name: string,
    readonly base: number,
    readonly size: number,
  ) {
    this.bytes = new Uint8Array(size);
  }
  read(addr: number): number {
    return this.bytes[addr] ?? 0;
  }
  write(addr: number, val: number): void {
    this.bytes[addr] = val & 0xff;
  }
  // oxlint-disable-next-line class-methods-use-this, no-empty-function -- the Device interface: this device does nothing on a tick
  tick(): void {}
}
