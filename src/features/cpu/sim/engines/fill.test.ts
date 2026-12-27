// fill: the line store, on every engine against the reference (the random programs of atomics.test.ts use it too).
import { describe, expect, it } from 'vitest';
import { CONFIGS, WIDE_CONFIGS, firstMemDiff, runEngine, runRef } from './testutil';

const DATA = 0x10_00;

/** A line set to a value from an address in its middle, read back at once as words and bytes, a word stored over it, and the lines beside it. */
const HAND = `
    li s3, ${DATA}
    li t0, 0x11223344
    fill t0, 0(s3)
    fill t0, 16(s3)
    fill t0, 32(s3)
    fill zero, 23(s3)
    lw a0, 16(s3)
    lw a1, 28(s3)
    li t1, 0x55667788
    fill t1, 20(s3)
    lbu a2, 30(s3)
    lb a3, 16(s3)
    sw zero, 24(s3)
    lw t2, 24(s3)
    lw t3, 28(s3)
    lw s0, 12(s3)
    lw s1, 32(s3)
    ecall`;

/** Clears 1 KB, a word or a line at a time, four stores a pass. */
const clear = (op: string, step: number): string => `
    li t0, ${DATA}
    li t1, ${DATA + 1024}
  again:
${[0, 1, 2, 3].map((k) => `    ${op} zero, ${k * step}(t0)`).join('\n')}
    addi t0, t0, ${4 * step}
    bne t0, t1, again
    ecall`;

const word = (mem: Uint8Array, addr: number): number =>
  new DataView(mem.buffer, mem.byteOffset).getUint32(addr, true) >>> 0;

describe('fill in the reference', () => {
  it('writes the four words of the line that holds the address, and no other', () => {
    const { mem } = runRef(HAND);
    const line = (at: number): number[] => [0, 4, 8, 12].map((k) => word(mem, DATA + at + k));
    expect(line(0)).toStrictEqual(Array.from({ length: 4 }, () => 0x11_22_33_44));
    expect(line(16)).toStrictEqual([0x55_66_77_88, 0x55_66_77_88, 0, 0x55_66_77_88]);
    expect(line(32)).toStrictEqual(Array.from({ length: 4 }, () => 0x11_22_33_44));
  });
});

describe.each([...CONFIGS, ...WIDE_CONFIGS])('fill vs reference: $name', ({ make }) => {
  it('hand-written semantics, with loads that follow at once', () => {
    const ref = runRef(HAND),
      got = runEngine(make(), HAND);
    expect(got.regs).toStrictEqual(ref.regs);
    expect(firstMemDiff(got.mem, ref.mem)).toBe(-1);
  });

  it('clears memory in about a quarter of the time of word stores: a line is one store', () => {
    const words = runEngine(make(), clear('sw', 4)).cycles,
      lines = runEngine(make(), clear('fill', 16)).cycles;
    expect(words / lines).toBeGreaterThan(3);
    expect(words / lines).toBeLessThan(4.2);
  });
});
