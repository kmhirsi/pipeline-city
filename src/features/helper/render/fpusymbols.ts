// Inside the blocks of the maths coprocessor's die (HELPER.md "What you see"): the drawing of each symbol and what it shows now. The digits are the real ones of
// the numbers at work (fpusteps.ts).

import type { Rect } from '@/features/cpu/render/core/cpuplan';
import type * as fputypes from '../sim/fputypes';
import { across, down } from './helperpen';
import type * as penTypes from './helperpen';
import * as steps from './fpusteps';

export type FpuPhase = 'idle' | 'in' | 'work' | 'out';

/** What the chip does now: an operation `k` through its phase, or none. */
export interface FpuShow {
  phase: FpuPhase;
  k: number;
  e: Omit<fputypes.FpuLogEntry, 'seq'> | null;
  v: fputypes.FpuView;
}

const SIGN = { add: '+', sub: '-', mul: 'x', div: '/' } as const;
const NAME = { add: 'ADD', sub: 'SUBTRACT', mul: 'MULTIPLY', div: 'DIVIDE' } as const;

/** A number as the die writes it. */
export function shown(x: number): string {
  if (Number.isInteger(x) && Math.abs(x) < 1e6) {
    return String(x);
  }
  const s = x.toPrecision(5);
  return s.length > 8 ? x.toExponential(2) : s;
}

// ---- the register stack: the top of the pile first
const PLACES = 8;

const stackGeom = (a: Rect): { name: Rect; value: Rect }[] =>
  down(a, PLACES, 6).map((r) => ({
    name: { x: r.x, y: r.y, w: 44, h: r.h },
    value: { x: r.x + 50, y: r.y, w: r.w - 50, h: r.h },
  }));

function drawStack({ a, panel, mid }: penTypes.Pen): void {
  for (const [k, r] of stackGeom(a).entries()) {
    mid(r.name, k === 0 ? 'top' : String(k), 15);
    panel(r.value);
  }
}

/** The pile, its top first: as the replayed operation found it (its two numbers) and left it (its answer), else as it is now. */
function pileOf({ v, phase, e }: FpuShow): number[] {
  if (e && phase === 'in') {
    return [e.b, e.a];
  }
  return e && phase === 'out' ? [e.result] : v.stack.toReversed();
}

function liveStack(a: Rect, s: FpuShow): penTypes.Live {
  const out: penTypes.Live = { lit: [], texts: [] },
    { phase } = s,
    rows = stackGeom(a);
  for (const [k, x] of pileOf(s).entries()) {
    const rect = rows[k]?.value;
    if (rect) {
      out.lit.push({ rect, color: 'st', a: 0.22 });
      out.texts.push({ rect, text: shown(x), fit: 9, cap: 22 });
    }
  }
  // the two numbers an operation takes, and the place its answer goes to
  const used = { idle: 0, in: 2, work: 0, out: 1 }[phase];
  for (const r of rows.slice(0, used)) {
    out.lit.push({ rect: r.value, color: phase === 'out' ? 'mul' : 'alu', a: 0.4 });
  }
  return out;
}

// ---- the arithmetic unit: the two numbers, the four steps, the answer
const STEPS = ['LINE UP', 'DIGITS', 'SHIFT', 'ROUND'] as const;

interface UnitGeom {
  a: Rect;
  op: Rect;
  b: Rect;
  names: Rect[];
  align: Rect[][];
  digits: Rect[][];
  shift: Rect[];
  round: Rect;
  answer: Rect;
}

function unitGeom(r: Rect): UnitGeom {
  const gut = 88,
    x = r.x + gut,
    w = r.w - gut;
  const y = (f: number): number => r.y + r.h * f;
  const band = (f0: number, f1: number): Rect => ({ x, y: y(f0), w, h: r.h * (f1 - f0) });
  const head = band(0, 0.12);
  return {
    a: { ...head, w: w * 0.42 },
    op: { ...head, x: x + w * 0.44, w: w * 0.12 },
    b: { ...head, x: x + w * 0.58, w: w * 0.42 },
    names: (
      [
        [0.17, 0.29],
        [0.34, 0.68],
        [0.73, 0.79],
        [0.86, 1],
      ] as const
    ).map(([f0, f1]) => ({ x: r.x, y: y(f0), w: gut - 8, h: r.h * (f1 - f0) })),
    align: down(band(0.17, 0.29), 2, 6).map((q) => across(q, 24, 2)),
    digits: down(band(0.34, 0.68), steps.ROWS, 4).map((q) => across(q, 24, 2)),
    shift: across(band(0.73, 0.79), 24, 2),
    round: { ...band(0.86, 1), w: w * 0.3 },
    answer: { ...band(0.86, 1), x: x + w * 0.38, w: w * 0.62 },
  };
}

function drawUnit({ a, panel, tile, mid }: penTypes.Pen): void {
  const q = unitGeom(a);
  for (const r of [q.a, q.op, q.b, q.round, q.answer]) {
    panel(r);
  }
  for (const r of [...q.align.flat(), ...q.digits.flat(), ...q.shift]) {
    tile(r);
  }
  for (const [k, r] of q.names.entries()) {
    mid(r, STEPS[k] ?? '', 15);
  }
  mid(q.round, 'nearest', 15);
}

/** Lights the digits that are 1. */
function bits(
  out: penTypes.Live,
  cells: readonly Rect[],
  { digits, color }: { digits: number; color: penTypes.Key },
): void {
  for (const [k, rect] of cells.entries()) {
    if (steps.digit(digits, k)) {
      out.lit.push({ rect, color, a: 0.75 });
    }
  }
}

/** Where the four steps start and end in the unit's time: the digits take most of it. */
const CUTS = { digits: 0.18, shift: 0.78, round: 0.9 } as const;

function liveUnit(r: Rect, { e, phase, k }: FpuShow): penTypes.Live {
  const out: penTypes.Live = { lit: [], texts: [] };
  if (!e || phase === 'idle') {
    return out;
  }
  const q = unitGeom(r),
    pa = steps.partsOf(e.a),
    pb = steps.partsOf(e.b),
    t = { in: 0, work: k, out: 1 }[phase];
  out.texts.push(
    { rect: q.a, text: shown(e.a), fit: 9, cap: 26 },
    { rect: q.op, text: SIGN[e.op], cap: 30 },
    { rect: q.b, text: shown(e.b), fit: 9, cap: 26 },
  );
  out.lit.push(
    { rect: q.a, color: 'alu', a: 0.3 },
    { rect: q.b, color: 'alu', a: 0.3 },
    { rect: q.op, color: 'mul', a: 0.5 },
  );
  if (phase === 'in') {
    return out;
  }
  const [first, second] = q.align,
    adds = e.op === 'add' || e.op === 'sub',
    gap = adds ? Math.min(24, Math.abs(pa.exp - pb.exp)) : 0,
    moved = Math.round(gap * Math.min(1, t / CUTS.digits)),
    big = pa.exp >= pb.exp || !adds;
  bits(out, first ?? [], { digits: (big ? pa : pb).digits, color: 'alu' });
  bits(out, second ?? [], { digits: Math.floor((big ? pb : pa).digits / 2 ** moved), color: 'alu' });
  const rows = steps.digitRows(e, Math.min(1, Math.max(0, (t - CUTS.digits) / (CUTS.shift - CUTS.digits))));
  for (const [i, digits] of rows.entries()) {
    bits(out, q.digits[i] ?? [], {
      digits: digits ?? 0,
      color: i === rows.length - 1 && e.op === 'div' ? 'st' : 'mul',
    });
  }
  if (t >= CUTS.shift) {
    bits(out, q.shift, { digits: steps.partsOf(e.result).digits, color: 'ld' });
  }
  if (t >= CUTS.round) {
    out.lit.push({ rect: q.round, color: 'ld', a: 0.5 }, { rect: q.answer, color: 'st', a: 0.45 });
    out.texts.push({ rect: q.answer, text: shown(e.result), fit: 9, cap: 28 });
  }
  return out;
}

// ---- the step counter: a cell for each cycle of the operation
const MOST = 24;

function seqGeom(a: Rect): { note: Rect; cells: Rect[] } {
  return {
    note: { ...a, h: a.h * 0.42 },
    cells: down({ ...a, y: a.y + a.h * 0.5, h: a.h * 0.5 }, 2, 6).flatMap((r) => across(r, MOST / 2, 5)),
  };
}

function drawSeq({ a, tile }: penTypes.Pen): void {
  for (const r of seqGeom(a).cells) {
    tile(r);
  }
}

function liveSeq(a: Rect, { e, phase, k, v }: FpuShow): penTypes.Live {
  const q = seqGeom(a);
  if (!e || phase === 'idle') {
    const all = v.ops.add + v.ops.sub + v.ops.mul + v.ops.div;
    return { lit: [], texts: [{ rect: q.note, text: `${all} done, waiting`, fit: 20, cap: 22 }] };
  }
  const span = Math.max(1, e.cycles),
    at = { in: 0, work: Math.min(span, 1 + Math.floor(k * span)), out: span }[phase];
  return {
    lit: q.cells.slice(0, span).map((rect, i) => ({ rect, color: 'br', a: i < at ? 0.8 : 0.28 })),
    texts: [{ rect: q.note, text: `${NAME[e.op]} ${at} of ${span}`, fit: 20, cap: 22 }],
  };
}

// ---- the bus interface: a lane for each thing that crosses it
const LANES = ['number', 'command', 'answer', 'wait'] as const;

const busGeom = (a: Rect): { name: Rect; cells: Rect[] }[] =>
  down(a, LANES.length, 12).map((r) => ({
    name: { ...r, w: 82 },
    cells: across({ ...r, x: r.x + 90, w: r.w - 90 }, 10, 4),
  }));

function drawBus({ a, tile, lab }: penTypes.Pen): void {
  for (const [k, r] of busGeom(a).entries()) {
    lab({ x: r.name.x, y: r.name.y + r.name.h / 2 }, LANES[k] ?? '', 15);
    for (const c of r.cells) {
      tile(c);
    }
  }
}

function liveBus(a: Rect, { phase, k }: FpuShow): penTypes.Live {
  const on = { idle: [], in: [0, 1], work: [3], out: [2] }[phase] as number[];
  return {
    lit: on.flatMap((lane) =>
      (busGeom(a)[lane]?.cells ?? []).flatMap((rect, i) => {
        // numbers and commands run in from the processor (east), answers run out to it
        const at = lane === 2 ? i / 10 : 1 - i / 10;
        const near = lane === 3 ? 0.5 : 1 - Math.min(1, Math.abs(at - k) * 3);
        return near > 0.05 ? [{ rect, color: lane === 3 ? ('bad' as const) : ('alu' as const), a: 0.75 * near }] : [];
      }),
    ),
    texts: [],
  };
}

export const FPU_SYMBOLS = {
  stack: { draw: drawStack, live: liveStack },
  unit: { draw: drawUnit, live: liveUnit },
  seq: { draw: drawSeq, live: liveSeq },
  bus: { draw: drawBus, live: liveBus },
} as const;
