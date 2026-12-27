// The shapes of the maths coprocessor (fpu.ts).

export type FpuOpName = 'add' | 'sub' | 'mul' | 'div';

/** CPU cycles an operation takes in the unit (a subtraction takes the adder's). */
export interface FpuConfig {
  add: number;
  mul: number;
  div: number;
}

/** One finished or running operation: `a op b = result`. */
export interface FpuLogEntry {
  seq: number;
  op: FpuOpName;
  a: number;
  b: number;
  result: number;
  cycles: number;
}

/** What the chip shows from the outside: the stack (top last), the operation that runs and the last ones. */
export interface FpuView {
  stack: number[];
  /** The operation that runs (null: the unit is free), the cycles it takes, the cycles left and its numbers. */
  op: FpuOpName | null;
  left: number;
  span: number;
  a: number;
  b: number;
  result: number;
  error: boolean;
  /** Since power-on: operations by kind, and the cycles the CPU waited for the unit. */
  ops: Record<FpuOpName, number>;
  waits: number;
  log: FpuLogEntry[];
  cycles: FpuConfig;
}
