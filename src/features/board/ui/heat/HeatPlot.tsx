// The plot of the last minutes in the card of the Airflow overlay: the part, its water, the air round it, and the limit.
import type { JSX } from 'preact';
import * as lines from './plotLines';
import { deg } from './heatWords';

const LABEL_X = lines.PLOT.right + 8;

export function HeatPlot({ plot, limitC }: { plot: lines.Plot; limitC: number }): JSX.Element {
  const { left, right, w, h, text } = lines.PLOT;
  return (
    <svg class="ht-plot" viewBox={`0 0 ${w} ${h}`} font-size={text} aria-hidden="true">
      {plot.ticks.map(({ c, y }) => (
        <g key={c}>
          <path class="ht-grid" d={`M${left} ${y}H${right}`} />
          <text class="n" x={left - 7} y={y + 5} text-anchor="end">
            {c}
          </text>
        </g>
      ))}
      <path class="ht-limit" d={`M${left} ${plot.limitY}H${right}`} />
      <text class="limit" x={LABEL_X} y={plot.limitLabelY + 5}>
        slows at {deg(limitC)}
      </text>
      {plot.lines.toReversed().map(({ key, label, path, y }) => (
        <g key={key} class={`ht-l ${key}`}>
          <path d={path} />
          <text x={LABEL_X} y={y + 5}>
            {label}
          </text>
        </g>
      ))}
      <text x={left} y={h - 3}>
        {plot.since}
      </text>
      <text x={right} y={h - 3} text-anchor="end">
        now
      </text>
    </svg>
  );
}
