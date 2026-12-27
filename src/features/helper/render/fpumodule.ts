// The maths coprocessor's view (helperview.ts): the die under its lid with the register stack as it is, and the operations of the last moments, each worked
// through digit by digit.

import { Container } from 'pixi.js';
import type { Theme } from '@/core/render/theme';
import type * as fputypes from '../sim/fputypes';
import type * as simTypes from '../sim/view';
import { DiePanel } from './diepanel';
import { FPU_SYMBOLS } from './fpusymbols';
import type * as showTypes from './fpusymbols';
import type * as geoTypes from './helpergeo';
import { FPU_PLAN } from './helperplans';
import type * as planTypes from './helperplans';
import { ModuleCopper, lay } from './moduleview';
import type * as moduleTypes from './moduleview';
import { Replay, phaseAt } from './replay';

type FpuPhase = showTypes.FpuPhase;
type FpuShow = showTypes.FpuShow;

const EMPTY: fputypes.FpuView = {
  stack: [],
  op: null,
  left: 0,
  span: 0,
  a: 0,
  b: 0,
  result: 0,
  error: false,
  ops: { add: 0, sub: 0, mul: 0, div: 0 },
  waits: 0,
  log: [],
  cycles: { add: 1, mul: 1, div: 1 },
};

const CUTS = [
  ['in', 0],
  ['work', 0.16],
  ['out', 0.86],
] as const satisfies readonly (readonly [FpuPhase, number])[];
/** An operation's replay (ms): longer for one of more cycles, so a division reads as the slow one. */
const lengthOf = (e: fputypes.FpuLogEntry): number => 1500 + 60 * e.cycles;

const ACTIVE: Record<FpuPhase, planTypes.HelperBlockKind[]> = {
  idle: [],
  in: ['bus', 'stack'],
  work: ['unit', 'seq'],
  out: ['stack', 'bus'],
};

export const fpuSpec = {
  plan: FPU_PLAN,
  symbols: {
    stack: { color: 'st', ...FPU_SYMBOLS.stack },
    unit: { color: 'mul', ...FPU_SYMBOLS.unit },
    seq: { color: 'br', ...FPU_SYMBOLS.seq },
    bus: { color: 'alu', ...FPU_SYMBOLS.bus },
  },
} as const;

export class FpuModule implements moduleTypes.Module {
  readonly root = new Container();
  readonly side: number;
  private v: fputypes.FpuView = EMPTY;
  private readonly die: DiePanel<FpuShow>;
  private readonly copper: ModuleCopper;
  private readonly replay = new Replay<fputypes.FpuLogEntry>(lengthOf);
  private sent = '';

  constructor(T: Theme, geo: geoTypes.HelperGeo) {
    const [chip] = geo.chips;
    this.die = new DiePanel<FpuShow>(T, fpuSpec);
    this.copper = new ModuleCopper(T, geo.nets);
    this.side = chip?.die.w ?? 1;
    this.root.addChild(this.copper.root);
    if (chip) {
      this.root.addChild(lay(this.die.root, chip.die, FPU_PLAN.die.w));
    }
  }

  feed(s: simTypes.HelperView | null): void {
    this.v = s?.kind === 'fpu' ? s : EMPTY;
    this.replay.feed(s?.kind === 'fpu' ? s.log : null);
  }

  advance(ms: number): void {
    this.replay.advance(ms);
  }

  /** The replay, or else the operation the chip is in right now (seen when the game steps slowly). */
  private show(): FpuShow {
    const at = this.replay.now,
      { v } = this;
    if (at) {
      return { ...phaseAt<FpuPhase>(at.t, CUTS), e: at.step, v };
    }
    if (v.op !== null) {
      const { op, a, b, result, span } = v;
      return { phase: 'work', k: span > 0 ? 1 - v.left / span : 1, e: { op, a, b, result, cycles: span }, v };
    }
    return { phase: 'idle', k: 0, e: null, v };
  }

  frame(now: number, words: number): void {
    const s = this.show();
    this.fly(s, now);
    this.die.frame(s, ACTIVE[s.phase], now);
    this.copper.frame(now);
    for (const w of this.die.words) {
      w.alpha = words;
      w.visible = words > 0.01;
    }
  }

  private fly(s: FpuShow, now: number): void {
    const key = `${this.replay.now?.step.seq ?? 'live'}:${s.phase}`;
    if (key === this.sent) {
      return;
    }
    this.sent = key;
    const { die, copper } = this;
    if (s.phase === 'in') {
      copper.send('cpu', { back: true, t0: now, dur: 240, color: 'alu' });
      die.send({ link: 'bus-stack', t0: now + 100, dur: 260, color: 'alu' });
      die.send({ link: 'bus-seq', t0: now + 100, dur: 320, color: 'br' });
    } else if (s.phase === 'work') {
      die.send({ link: 'stack-unit', t0: now, dur: 260, color: 'alu' });
      die.send({ link: 'seq-unit', t0: now, dur: 260, color: 'br' });
    } else if (s.phase === 'out') {
      die.send({ link: 'stack-unit', back: true, t0: now, dur: 220, color: 'mul' });
      die.send({ link: 'bus-stack', back: true, t0: now + 160, dur: 220, color: 'st' });
      copper.send('cpu', { t0: now + 260, dur: 220, color: 'st' });
    }
  }
}
