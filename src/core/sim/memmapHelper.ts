// Memory map: the maths coprocessor in the helper slot (`memmap.ts` re-exports it). See src/features/helper/HELPER.md.

export const FPU_BASE = 0x40_0f_00_00;
export const FPU_SIZE = 0x10_00;
/** Registers (word access, offsets from FPU_BASE). A value is the 32 bits of a single-precision number. An access that needs the unit while it works holds the CPU until it is done. */
export const FPU_REG = {
  /** ro: FpuStatus bits, and the depth of the stack in bits 8 to 11. Never waits. */
  STATUS: 0x00,
  /** wo: put a value on the stack. */
  PUSH: 0x04,
  /** wo: put a whole number on the stack, converted. */
  PUSH_INT: 0x08,
  /** wo: an FpuOp. Starts when written. */
  CMD: 0x0c,
  /** ro: take the top of the stack off and read it. */
  POP: 0x10,
  /** ro: take the top of the stack off and read its whole part. */
  POP_INT: 0x14,
} as const;
export const FpuStatus = { Busy: 1, Error: 2, Present: 4 } as const;
/** Operations: each takes the two values on top of the stack (`below op top`) and puts the result there. `Init` empties the stack. */
export const FpuOp = { Init: 1, Add: 2, Sub: 3, Mul: 4, Div: 5 } as const;
/** Values the stack holds. */
export const FPU_STACK = 8;
