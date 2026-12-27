// The pace in the parts of a program (table.ts): a loop that waits for a lock is slower than one that adds numbers, and the kernel has many of both. A part is 64
// bytes of code.

const SHIFT = 6;
const COUNT = 1024;
/** Instructions in one part before its own pace counts. */
const SOME = 64;

/** The part of the code that `pc` is in. */
export const regionOf = (pc: number): number => (pc >>> SHIFT) & (COUNT - 1);

export class Regions {
  private readonly instructions = new Float64Array(COUNT);
  /** The cycles that they took, and those that they would have taken at the pace of the whole program in the same places. */
  private readonly cycles = new Float64Array(COUNT);
  private readonly expected = new Float64Array(COUNT);

  /** `instructions` took `cycles` in a part, where the whole program goes at `pace`. */
  add(region: number, seen: { cycles: number; instructions: number }, pace: number): void {
    this.cycles[region] = (this.cycles[region] ?? 0) + seen.cycles;
    this.instructions[region] = (this.instructions[region] ?? 0) + seen.instructions;
    this.expected[region] = (this.expected[region] ?? 0) + seen.instructions * pace;
  }

  /** How much slower than the whole program an instruction is in a part. */
  factor(region: number): number {
    return (this.instructions[region] ?? 0) >= SOME ? (this.cycles[region] ?? 0) / (this.expected[region] ?? 1) : 1;
  }
}
