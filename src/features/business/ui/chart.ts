// The geometry of the profit chart: the last hour, a point a minute, in the units of its drawing (the drawing scales with the window).

/** `narrow` is its width on a phone, so that the text keeps its size. */
export const CHART = { width: 560, narrow: 340, height: 190, left: 56, right: 10, top: 26, bottom: 26 } as const;
const MINUTES = 60;
/** Gaps between the lines of the grid: 1, 2 or 5 times a power of ten. */
const STEPS = [1, 2, 5, 10];

export interface Plot {
  x: (minutesAgo: number) => number;
  y: (dollars: number) => number;
  grid: number[];
}

/** The distance between two lines, for at most four of them over `span` dollars. */
function stepFor(span: number): number {
  const rough = Math.max(1, span / 4);
  const ten = 10 ** Math.floor(Math.log10(rough));
  return (STEPS.find((s) => s * ten >= rough) ?? 10) * ten;
}

export function plotOf(history: readonly number[], width: number = CHART.width): Plot {
  const high = Math.max(1, ...history);
  const low = Math.min(0, ...history);
  const step = stepFor(high - low);
  const top = Math.ceil(high / step) * step;
  const bottom = Math.floor(low / step) * step;
  const { height, left, right } = CHART;
  const grid = Array.from({ length: Math.round((top - bottom) / step) + 1 }, (_, i) => bottom + i * step);
  return {
    x: (ago) => left + (1 - ago / MINUTES) * (width - left - right),
    y: (dollars) => CHART.top + (1 - (dollars - bottom) / (top - bottom)) * (height - CHART.top - CHART.bottom),
    grid,
  };
}

/** The minute (counted back from now) under a place on the drawing, among the minutes that there are. */
export function minuteAt(x: number, count: number, width: number = CHART.width): number {
  const { left, right } = CHART;
  const ago = Math.round((1 - (x - left) / (width - left - right)) * MINUTES);
  return Math.min(Math.max(0, count - 1), Math.max(0, ago));
}
