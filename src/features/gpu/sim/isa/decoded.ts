// Instruction words decoded once: a kernel runs the same few words again and again, and the engines ask for each of them more than once a cycle.

import * as isa from './isa';
import { RUNS } from './refops';
import type * as ops from './refops';
import { must } from '../must';

/** What an instruction does, for the card's view: ALU work, a load, a store, a mask change, a branch, or the rest. */
export type GpuStepKind = 'alu' | 'ld' | 'st' | 'mask' | 'br' | 'sys';

/** Every instruction not listed is ALU work. */
const STEP_KINDS: Record<string, GpuStepKind> = {
  vld: 'ld',
  vst: 'st',
  mseteq: 'mask',
  msetne: 'mask',
  msetlt: 'mask',
  msetge: 'mask',
  mpush: 'mask',
  melse: 'mask',
  mpop: 'mask',
  bany: 'br',
  jmp: 'br',
  bar: 'sys',
  halt: 'sys',
};

/** An instruction with what the engines ask of it. Shared: nobody changes it. */
export interface Decoded {
  readonly i: Readonly<isa.GpuInstr>;
  readonly word: number;
  readonly run: ops.Run;
  readonly kind: GpuStepKind;
  /** The source registers it reads (`a` is rs1, `b` is rs2) and the one it writes, else null. */
  readonly a: number | null;
  readonly b: number | null;
  readonly dest: number | null;
}

/** Words kept at most: a card's code area holds far fewer. */
const KEPT = 4096;
const known = new Map<number, Decoded | null>();

function describe(i: isa.GpuInstr, word: number): Decoded {
  const fmt = isa.GPU_SPEC_BY_NAME.get(i.name)?.fmt;
  const both = fmt === 'R' || fmt === 'M' || fmt === 'S';
  return {
    i,
    word,
    run: must(RUNS[i.name], 'instruction'),
    kind: STEP_KINDS[i.name] ?? 'alu',
    a: both || (fmt === 'I' && i.name !== 'vli') ? i.rs1 : null,
    b: both ? i.rs2 : null,
    dest: fmt === 'R' || fmt === 'I' || fmt === 'D' ? i.rd : null,
  };
}

/** `gpuDecode` with a memory: null for an illegal word. */
export function decoded(word: number): Decoded | null {
  const seen = known.get(word);
  if (seen !== undefined) {
    return seen;
  }
  if (known.size >= KEPT) {
    known.clear();
  }
  const i = isa.gpuDecode(word);
  const d = i ? describe(i, word) : null;
  known.set(word, d);
  return d;
}
