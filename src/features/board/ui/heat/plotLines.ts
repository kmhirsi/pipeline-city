// The lines of the plot: the temperatures of the last minutes as paths, and a word for each line that covers no other. Pure.
import type { HeatPart } from '../../sim/heat/types';
import type { Sample } from './heatHistory';
import { KIND } from './heatWords';

/** The drawing's own units: the page scales it with its text. */
export const PLOT = { w: 348, h: 168, left: 30, right: 236, top: 8, bottom: 146, text: 15 } as const;

interface PlotLine {
  key: 'part' | 'water' | 'air';
  label: string;
  path: string;
  /** The height of its word. */
  y: number;
}

export interface Plot {
  lines: PlotLine[];
  limitY: number;
  limitLabelY: number;
  ticks: { c: number; y: number }[];
  /** "3 min ago". */
  since: string;
}

const STEP_C = 20;
/** The least room between two words. */
const APART = 17;

/** The words keep their order from the top and move apart; none leaves the drawing. */
export function spread(wanted: readonly number[]): number[] {
  const order = wanted.map((y, k) => ({ y, k })).toSorted((a, b) => a.y - b.y || a.k - b.k),
    out: number[] = [];
  let next = -Infinity;
  for (const { y, k } of order) {
    next = Math.max(y, next + APART);
    out[k] = next;
  }
  // (from the foot up again: what went under it comes back)
  let last: number = PLOT.bottom + APART;
  for (const { k } of order.toReversed()) {
    last = Math.min(out[k] ?? 0, last - APART);
    out[k] = last;
  }
  return out;
}

const sinceText = (ticks: number): string =>
  ticks < 60 ? `${Math.round(ticks)} s ago` : `${Math.round(ticks / 60)} min ago`;

interface Asked {
  part: Pick<HeatPart, 'kind' | 'limitC'>;
  /** The id of its tag. */
  tag: string;
  roomC: number;
}

export function plotOf(samples: readonly Sample[], { part, tag, roomC }: Asked): Plot {
  const series = (
    [
      ['part', KIND[part.kind].name, (s: Sample) => s.temps.get(tag) ?? s.temps.get(part.kind) ?? null],
      ...(part.kind === 'cpu' ? [['water', 'Water', (s: Sample) => s.waterC] as const] : []),
      ['air', 'Case air', (s: Sample) => s.airC(part.kind)],
    ] as const
  ).map(([key, label, of]) => ({
    key,
    label,
    points: samples.flatMap((s) => {
      const c = of(s);
      return c === null ? [] : [{ tick: s.tick, c }];
    }),
  }));
  const all = series.flatMap((s) => s.points.map((p) => p.c)),
    lo = Math.floor((Math.min(roomC, ...all) - 1) / STEP_C) * STEP_C,
    hi = Math.max(part.limitC, ...all) + 4,
    from = samples[0]?.tick ?? 0,
    span = Math.max(1, (samples.at(-1)?.tick ?? 0) - from);
  const x = (tick: number): number => PLOT.left + ((tick - from) / span) * (PLOT.right - PLOT.left),
    y = (c: number): number => PLOT.bottom - ((c - lo) / (hi - lo)) * (PLOT.bottom - PLOT.top);
  const drawn = series.filter((s) => s.points.length > 1),
    limitY = y(part.limitC),
    [limitLabelY = 0, ...words] = spread([limitY, ...drawn.map((s) => y(s.points.at(-1)?.c ?? lo))]);
  return {
    lines: drawn.map(({ key, label, points }, k) => ({
      key,
      label,
      path: `M${points.map((p) => `${x(p.tick).toFixed(1)} ${y(p.c).toFixed(1)}`).join('L')}`,
      y: words[k] ?? 0,
    })),
    limitY,
    limitLabelY,
    ticks: Array.from({ length: Math.floor((hi - lo) / STEP_C) + 1 }, (_, k) => lo + k * STEP_C)
      .filter((c) => Math.abs(y(c) - limitY) > 8 || c === lo)
      .map((c) => ({ c, y: y(c) })),
    since: sinceText(span),
  };
}
