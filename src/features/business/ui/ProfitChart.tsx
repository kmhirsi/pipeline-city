// Profit a minute over the last hour, with a flag where a campaign began. The pointer or the arrow keys read one minute.

import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { CLIENT_TYPES } from '../sim/clientTypes';
import type { CampaignSnap } from '../sim/snapTypes';
import { CHART, minuteAt, plotOf } from './chart';
import type * as chart from './chart';
import * as fmt from './format';

const { height: H, left, right, top, bottom } = CHART;
/** How wide the drawing is now, in its own units. */
const widthNow = (): number => (globalThis.matchMedia('(width <= 48em)').matches ? CHART.narrow : CHART.width);

function Grid({ plot, W }: { plot: chart.Plot; W: number }): JSX.Element {
  return (
    <>
      {plot.grid.map((v) => (
        <g key={v}>
          <line class="grid" x1={left} x2={W - right} y1={plot.y(v)} y2={plot.y(v)} />
          <text x={left - 8} y={plot.y(v) + 4} text-anchor="end">
            {fmt.dollars(v)}
          </text>
        </g>
      ))}
      <text x={left} y={H - 6}>
        60 min ago
      </text>
      <text x={(left + W - right) / 2} y={H - 6} text-anchor="middle">
        30 min ago
      </text>
      <text x={W - right} y={H - 6} text-anchor="end">
        now
      </text>
    </>
  );
}

/** Room for a flag's name, in the units of the drawing. */
const NAME_ROOM = 130;

interface Flag {
  c: CampaignSnap;
  x: number;
  clear: boolean;
}

/** Where the campaigns began, oldest first; a name is left out (not `clear`) where it would run into the one before it. */
function flagsOf(campaigns: CampaignSnap[], plot: chart.Plot): Flag[] {
  const flags: Flag[] = [];
  for (const c of campaigns.filter((k) => k.startedAgo <= 59).toSorted((a, b) => b.startedAgo - a.startedAgo)) {
    const x = plot.x(c.startedAgo);
    const named = flags.findLast((f) => f.clear);
    flags.push({ c, x, clear: named === undefined || x - named.x > NAME_ROOM });
  }
  return flags;
}

function Flags({ campaigns, plot, W }: { campaigns: CampaignSnap[]; plot: chart.Plot; W: number }): JSX.Element {
  return (
    <>
      {flagsOf(campaigns, plot).map(({ c, x, clear }) => {
        const atEnd = x > W - NAME_ROOM;
        return (
          <g key={c.id}>
            <line class="flag" x1={x} x2={x} y1={clear ? 6 : top - 6} y2={H - bottom} />
            {clear && (
              <text x={x + (atEnd ? -6 : 6)} y={15} text-anchor={atEnd ? 'end' : 'start'}>
                {CLIENT_TYPES[c.type].name} campaign
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

const tip = (dollars: number, ago: number): string =>
  `${fmt.dollars(dollars)} a minute, ${ago === 0 ? 'now' : `${ago} min ago`}`;

const ARROWS: Readonly<Record<string, number>> = { ArrowLeft: 1, ArrowRight: -1 };

/** The drawing: the grid, the campaigns or the minute that is read (`read`, back from now), and the line. */
function Drawing({
  history,
  campaigns,
  read,
}: {
  history: number[];
  campaigns: CampaignSnap[];
  read: number | null;
}): JSX.Element {
  const W = widthNow();
  const plot = plotOf(history, W);
  const last = history.length - 1;
  const points = history.map((v, i) => `${plot.x(last - i).toFixed(1)},${plot.y(v).toFixed(1)}`).join(' ');
  const value = history[last - (read ?? 0)] ?? 0;
  const x = plot.x(read ?? 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} font-size="13" aria-hidden="true">
      <Grid plot={plot} W={W} />
      {read === null && <Flags campaigns={campaigns} plot={plot} W={W} />}
      <polyline class="line" points={points} />
      <circle cx={x} cy={plot.y(value)} r="4.5" />
      {read !== null && <line class="read" x1={x} x2={x} y1={top} y2={H - bottom} />}
      {read !== null && (
        <text class="tip" x={Math.min(W - 100, Math.max(left + 90, x))} y={15} text-anchor="middle">
          {tip(value, read)}
        </text>
      )}
    </svg>
  );
}

export function ProfitChart({ history, campaigns }: { history: number[]; campaigns: CampaignSnap[] }): JSX.Element {
  const [ago, setAgo] = useState<number | null>(null);
  const last = history.length - 1;
  const read = ago === null ? null : Math.min(ago, last);
  const clear = (): void => {
    setAgo(null);
  };
  return (
    <div
      class="lap-chart"
      // (the arrow keys move a mark over the minutes, as the pointer does)
      tabIndex={0}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a chart whose minutes are read one by one: a range input cannot hold the drawing
      role="slider"
      aria-label={`Profit a minute over the last ${history.length} minutes`}
      aria-valuemin={-last}
      aria-valuemax={0}
      aria-valuenow={-(read ?? 0)}
      aria-valuetext={tip(history[last - (read ?? 0)] ?? 0, read ?? 0)}
      onKeyDown={(e) => {
        const step = ARROWS[e.key];
        if (step !== undefined) {
          e.preventDefault();
          setAgo(Math.min(last, Math.max(0, (read ?? 0) + step)));
        }
      }}
      onBlur={clear}
      onPointerLeave={clear}
      onPointerMove={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const W = widthNow();
        setAgo(minuteAt(((e.clientX - box.left) / box.width) * W, history.length, W));
      }}
    >
      <Drawing history={history} campaigns={campaigns} read={read} />
    </div>
  );
}
