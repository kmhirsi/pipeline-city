// The drawn bars of the history: where the time of a job went, and what the cycles of the runs were spent on.
import type { JSX } from 'preact';
import { fmtNum, fmtTicks } from '@/core/ui/logic';
import * as joblog from '../../sim/joblog';
import { Art } from './art';
import type * as pictures from './art';
import { sumOf } from './names';
import type * as names from './names';

type Split = names.Split;

/** The four parts of a job's time, in the order that they come. */
const PARTS: readonly { id: keyof Split; name: string; art: pictures.ArtName; hint: string }[] = [
  { id: 'wait', name: 'At the door', art: 'door', hint: 'From the client until a machine took the job' },
  { id: 'queue', name: 'In line', art: 'line', hint: 'From there until it began to run' },
  { id: 'run', name: 'Running', art: 'cpu', hint: 'From the first cycle until its result was written' },
  { id: 'collect', name: 'Hand over', art: 'paid', hint: 'Until the client had the result' },
];

const inWords = (p: Split): string => PARTS.map(({ id, name }) => `${name} ${fmtTicks(p[id])}`).join(', ');
/** The longest part, the first of two that are as long. */
const slowOf = (p: Split): keyof Split => PARTS.toSorted((a, b) => p[b.id] - p[a.id])[0]?.id ?? 'run';

/** A job's time as a thin bar. `max`: the time that fills it, so that the bars of a list compare. */
export function TimeBar({ p, max }: { p: Split; max: number }): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- parts drawn as one picture: no native tag does that
    <span class="jw-time" role="img" aria-label={inWords(p)}>
      {PARTS.map(
        ({ id }) => p[id] > 0 && <i key={id} class={`at-${id}`} style={{ width: `${(p[id] / max) * 100}%` }} />,
      )}
    </span>
  );
}

/** A job's time as a wide bar with its parts under it, the longest in amber. */
export function TimeSplit({ p }: { p: Split }): JSX.Element {
  const total = Math.max(1, sumOf(p)),
    slow = slowOf(p),
    look = (id: keyof Split): string => `at-${id}${id === slow ? ' slow' : ''}`;
  return (
    <>
      {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- parts drawn as one picture: no native tag does that */}
      <div class="jw-split" role="img" aria-label={inWords(p)}>
        {PARTS.map(
          ({ id }) => p[id] > 0 && <i key={id} class={look(id)} style={{ width: `${(p[id] / total) * 100}%` }} />,
        )}
      </div>
      <div class="jw-parts">
        {PARTS.map(({ id, name, art, hint }) => (
          <div key={id} class={look(id)} title={hint}>
            <Art name={art} />
            <span>{name}</span>
            <b>{fmtTicks(p[id])}</b>
          </div>
        ))}
      </div>
    </>
  );
}

function CycleBar({ label, share, value }: { label: string; share: number; value: string }): JSX.Element {
  return (
    <div class="jw-cycle">
      <span>{label}</span>
      <i class="jw-bar">
        <u style={{ width: `${Math.min(1, share) * 100}%` }} />
      </i>
      <span class="v">{value}</span>
    </div>
  );
}

const percent = (x: number): string => `${Math.round(x * 100)}%`;

/** What the cycles of the runs were spent on, behind a fold: shut, it says what took the most. */
export function Inside({ win }: { win: joblog.JobWindow | undefined }): JSX.Element | null {
  if (!win || win.cycles <= 0) {
    return null;
  }
  // (the shares come largest first)
  const shares = joblog.stallShares(win),
    [top] = shares,
    ipc = win.retired / win.cycles;
  return (
    <details class="jw-inside">
      <summary>
        <b>Inside the runs</b>
        <span>
          {top && top.share >= 0.05 ? `${top.label} ${percent(top.share)}` : 'No stalls'}, {fmtNum(ipc, 2)} instructions
          a cycle
        </span>
      </summary>
      {shares.map((x) => (
        <CycleBar key={x.key} label={x.label} share={x.share} value={percent(x.share)} />
      ))}
      <CycleBar label="Instructions per cycle" share={ipc} value={fmtNum(ipc, 2)} />
    </details>
  );
}
