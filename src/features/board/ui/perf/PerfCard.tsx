// The full card of a part: its number, its bar and what the bar says, its other numbers, for the processor where its time goes, and why it slows the PC.
import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { PerfItem, PerfRow } from './perfItems';
import { Bar } from './PerfPill';
import type { PerfPlacer } from './perfPlacer';
import { useHeld } from './useHeld';

function Time({ rows, slow }: { rows: PerfRow[]; slow: string | null }) {
  return (
    <>
      <h3 class="pf-head">Where the time goes</h3>
      <ul class="pf-time">
        {rows.map((r) => (
          <li key={r.key} class={r.key === slow ? 'slow' : ''}>
            <span>{r.label}</span>
            <Bar share={r.share ?? 0} />
            <b>{r.text}</b>
          </li>
        ))}
      </ul>
    </>
  );
}

function Rows({ rows }: { rows: PerfRow[] }) {
  return (
    <dl class="pf-rows">
      {rows.map((r) => (
        <div key={r.key}>
          <dt>{r.label}</dt>
          <dd>{r.text}</dd>
        </div>
      ))}
    </dl>
  );
}

export interface CardProps {
  it: PerfItem;
  placer: PerfPlacer;
  /** The placer's name for this box: `tip` beside a pill, `card|<part>` in a corner. */
  place: string;
  /** The rows that show elsewhere (the hit rates on the die). */
  without?: readonly string[];
  /** The row of the time that is the bottleneck. */
  slowTime?: string | null;
}

export function PerfCard({ it, placer, place, without, slowTime = null }: CardProps): JSX.Element {
  const box = useRef<HTMLElement>(null);
  useHeld(placer, place, box);
  const rows = it.rows.filter((r) => without?.includes(r.key) !== true);
  return (
    <section
      ref={box}
      class={`st-at pf-card k-plate ${it.why === null ? '' : 'slow'} ${it.bar === null ? 'rest' : ''}`}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-to-interactive-role -- the card beside a pill is the pill's tooltip
      role={place === 'tip' ? 'tooltip' : undefined}
      aria-label={it.name}
    >
      <div class="pf-top">
        <span class="pf-name">{it.name}</span>
        <span class="pf-num">{it.num}</span>
        <span class="pf-unit">{it.unit}</span>
      </div>
      {it.bar !== null && <Bar share={it.bar} />}
      <p class="pf-cap">{it.caption}</p>
      {rows.length > 0 && <Rows rows={rows} />}
      {it.time.length > 0 && <Time rows={it.time} slow={slowTime} />}
      {it.note !== null && <p class="pf-note">{it.note}</p>}
      {it.why !== null && <p class="pf-why">{it.why}</p>}
    </section>
  );
}

/** A hit rate on its cache. */
export function DieMark({ row, placer }: { row: PerfRow; placer: PerfPlacer }): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  useHeld(placer, `mark|${row.key}`, box);
  return (
    <div ref={box} class="st-at pf-mark k-plate">
      <span class="pf-num">{row.text}</span>
      <span class="pf-unit">hits</span>
    </div>
  );
}

/** The machine is off: no part has a number. */
export function PcOff({ placer }: { placer: PerfPlacer }): JSX.Element {
  const box = useRef<HTMLParagraphElement>(null);
  useHeld(placer, 'off', box);
  return (
    <p ref={box} class="st-at pf-off k-plate">
      Turn the machine on to see how hard each part works
    </p>
  );
}
