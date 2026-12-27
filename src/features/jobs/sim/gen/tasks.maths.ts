/* oxlint-disable typescript/no-non-null-assertion -- the registers read here were written by the step before */
// The jobs that need numbers with a fraction (docs/JOBS.md "Maths"): a loan plan, a curve on the screen and a planet's path. Each is a list of stack steps
// (floatcode.ts), so the same program text runs on a maths coprocessor when one is fitted and on the soft-float library when none is, with the same answer.

import { Builder, blankRows, emitStatic, layoutLine, pad2, rowAddr } from './build';
import type * as buildTypes from './build';
import { FloatCode } from './floatcode';
import { FloatRef } from './floatref';
import type * as floatrefTypes from './floatref';
import { closeLine, openLine, rawWords } from './lines';

/** Runs `body` `count` times (`s1` counts down). */
function loop(b: Builder, count: number, body: () => void): void {
  const top = b.ns('turn');
  b.emit(`li s1, ${count}`);
  b.label(top);
  body();
  b.emit('addi s1, s1, -1', `bne s1, zero, ${top}`);
}

/** Loan plan: every month the bank adds the interest and takes the payment. Prints what is still owed at the end. */
const loan: buildTypes.TemplateFn = (rng, p) => {
  const b = new Builder();
  const months = 3 * p.scale + rng.nextInt(3);
  const owed = 700 + rng.nextInt(300);
  const yearly = 3 + rng.nextInt(60) / 10;
  const pay = Math.round((owed / (months + 12)) * 10) / 10;
  const o = openLine(b, p, { label: `loan ${months}mo left ` });
  const code = new FloatCode(b, p.fpu === true);
  const ref = new FloatRef();
  const setup: floatrefTypes.FloatStep[] = [
    { k: owed },
    { st: 'owed' },
    { k: yearly },
    { k: 1200 },
    'div',
    { k: 1 },
    'add',
    { st: 'rate' },
  ];
  const month: floatrefTypes.FloatStep[] = [{ ld: 'owed' }, { ld: 'rate' }, 'mul', { k: pay }, 'sub', { st: 'owed' }];
  const end: floatrefTypes.FloatStep[] = [{ ld: 'owed' }, { toInt: 'a0' }];
  code.steps(...setup);
  loop(b, months, () => {
    code.steps(...month);
  });
  code.steps(...end);
  ref.steps(...setup);
  for (let i = 0; i < months; i++) {
    ref.steps(...month);
  }
  ref.steps(...end);
  return closeLine(o, 'cli.loan request', ref.ints.get('a0')!);
};

/** The heights of the curve, low to high, one character each. */
const INK = '_,.-=*^';
const DOTS = 6;
/** The wave runs in steps of ink: `HIGH` up and down around the middle one. */
const HIGH = 3.4;
const MIDDLE = 3;

/** The next point of the wave, and its height as whole steps of ink from the middle. */
const NEXT: readonly floatrefTypes.FloatStep[] = [
  { ld: 'c' },
  { ld: 'now' },
  'mul',
  { ld: 'last' },
  'sub',
  { ld: 'now' },
  { st: 'last' },
  { st: 'now' },
];
const HEIGHT: readonly floatrefTypes.FloatStep[] = [{ ld: 'now' }, { toInt: 'a0' }];

/** What the wave's program has to draw. */
function drawn(setup: readonly floatrefTypes.FloatStep[], skip: number): string {
  const ref = new FloatRef();
  ref.steps(...setup);
  let text = '';
  for (let d = 0; d < DOTS; d++) {
    for (let i = 0; i < skip; i++) {
      ref.steps(...NEXT);
    }
    ref.steps(...HEIGHT);
    text += INK[ref.ints.get('a0')! + MIDDLE];
  }
  return text;
}

/** Curve plot: a sine wave drawn point by point on the monitor. Each point follows from the two before it: next = c * now - last. */
const wave: buildTypes.TemplateFn = (rng, p) => {
  const b = new Builder();
  const skip = p.scale; // points worked out for each one drawn
  const step = (0.6 + rng.nextInt(30) / 100) / skip;
  const phase = rng.nextInt(60) / 10;
  const head = `#${pad2(p.jobId)} wave `;
  b.emit(`li s0, ${rowAddr(p.row)}`);
  emitStatic(b, layoutLine([head]), 0);
  b.emit(`addi s0, s0, ${head.length}`);
  const code = new FloatCode(b, p.fpu === true);
  const setup: floatrefTypes.FloatStep[] = [
    { k: 2 * Math.cos(step) },
    { st: 'c' },
    { k: HIGH * Math.sin(phase - step) },
    { st: 'last' },
    { k: HIGH * Math.sin(phase) },
    { st: 'now' },
  ];
  const ink = b.ns('ink');
  b.addData(
    rawWords(
      ink,
      Array.from(INK, (ch) => ch.codePointAt(0)!),
    ),
  );
  code.steps(...setup);
  loop(b, DOTS, () => {
    code.steps(...Array.from({ length: skip }, () => NEXT).flat(), ...HEIGHT);
    b.emit(
      `la t0, ${ink}`,
      'slli a0, a0, 2',
      'add t0, t0, a0',
      `lw t1, ${4 * MIDDLE}(t0)`,
      'sb t1, 0(s0)',
      'addi s0, s0, 1',
    );
  });
  return b.finish('cli.wave request', blankRows(p.row) + head + drawn(setup, skip));
};

/** `v` moves by the pull along `axis`, then `axis` by `v`. */
const move = (axis: string, v: string, dt: number): floatrefTypes.FloatStep[] => [
  { ld: v },
  { ld: axis },
  { ld: 'pull' },
  'mul',
  'sub',
  { st: v },
  { ld: axis },
  { ld: v },
  { k: dt },
  'mul',
  'add',
  { st: axis },
];

/** One step of the orbit. */
const orbitTurn = (dt: number): floatrefTypes.FloatStep[] => [
  // r2 = x * x + y * y
  { ld: 'x' },
  { ld: 'x' },
  'mul',
  { ld: 'y' },
  { ld: 'y' },
  'mul',
  'add',
  { st: 'r2' },
  // w = w * (1.5 - r2 / 2 * w * w), close to 1 / r
  { ld: 'w' },
  { k: 1.5 },
  { ld: 'r2' },
  { k: 0.5 },
  'mul',
  { ld: 'w' },
  'mul',
  { ld: 'w' },
  'mul',
  'sub',
  'mul',
  { st: 'w' },
  // pull = w / r2 * dt
  { ld: 'w' },
  { ld: 'r2' },
  'div',
  { k: dt },
  'mul',
  { st: 'pull' },
  ...move('x', 'vx', dt),
  ...move('y', 'vy', dt),
];

/**
 * Orbit: a planet around a star, step by step. Gravity needs 1 / distance, found with one round of Newton's method from the value of the step before. Prints the
 * distance at the end (100 is the distance of a circle).
 */
const orbit: buildTypes.TemplateFn = (rng, p) => {
  const b = new Builder();
  const turns = 3 * p.scale;
  const speed = 0.85 + rng.nextInt(30) / 100;
  const dt = 0.05 + rng.nextInt(10) / 100;
  const o = openLine(b, p, { label: 'orbit at ' });
  const code = new FloatCode(b, p.fpu === true);
  const ref = new FloatRef();
  const setup: floatrefTypes.FloatStep[] = [
    { k: 1 },
    { st: 'x' },
    { k: 0 },
    { st: 'y' },
    { k: 0 },
    { st: 'vx' },
    { k: speed },
    { st: 'vy' },
    { k: 1 },
    { st: 'w' },
  ];
  const turn = orbitTurn(dt);
  const end: floatrefTypes.FloatStep[] = [{ k: 100 }, { ld: 'w' }, 'div', { toInt: 'a0' }];
  code.steps(...setup);
  loop(b, turns, () => {
    code.steps(...turn);
  });
  code.steps(...end);
  ref.steps(...setup);
  for (let i = 0; i < turns; i++) {
    ref.steps(...turn);
  }
  ref.steps(...end);
  return closeLine(o, 'cli.orbit request', ref.ints.get('a0')!);
};

export const MATHS_TEMPLATES: Record<string, buildTypes.TemplateFn> = {
  'cli.loan': loan,
  'cli.wave': wave,
  'cli.orbit': orbit,
};
