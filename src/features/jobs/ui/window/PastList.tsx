// The list of the history: the jobs that ended, the newest or the slowest first.
import type { JSX } from 'preact';
import { fmtTicks } from '@/core/ui/logic';
import { order, picked } from '@/core/ui/panels/logState';
import * as joblog from '../../sim/joblog';
import { KindArt } from './art';
import { TimeBar } from './bars';
import { nameOf } from './names';

const ORDERS = [
  { id: 'new', label: 'Newest' },
  { id: 'slow', label: 'Slowest' },
] as const;

function OrderPick(): JSX.Element {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="k-seg" role="group" aria-label="Order">
      {ORDERS.map(({ id, label }) => (
        <button
          type="button"
          key={id}
          class={order.value === id ? 'on' : ''}
          aria-pressed={order.value === id}
          onClick={() => {
            order.value = id;
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function Row({ e, max }: { e: joblog.JobLogEntry; max: number }): JSX.Element {
  const p = joblog.phasesOf(e),
    done = e.outcome === 'done',
    on = picked.value === e.id;
  return (
    <button
      type="button"
      class={`jw-job${done ? '' : ' off'}${on ? ' on' : ''}`}
      aria-pressed={on}
      title={`${nameOf(e.type)} #${e.id}. ${joblog.verdictOf(e).tag}`}
      onClick={() => {
        picked.value = on ? null : e.id;
      }}
    >
      <KindArt kind={e.type} />
      <span class="nm">{nameOf(e.type)}</span>
      <span class="v">{done ? fmtTicks(p.total) : 'Lost'}</span>
      <TimeBar p={p} max={max} />
    </button>
  );
}

const timeOf = (e: joblog.JobLogEntry): number => joblog.phasesOf(e).total;
const slowestFirst = (a: joblog.JobLogEntry, b: joblog.JobLogEntry): number => timeOf(b) - timeOf(a);
const newestFirst = (a: joblog.JobLogEntry, b: joblog.JobLogEntry): number => b.end - a.end || b.id - a.id;

export function PastList({ all }: { all: joblog.JobLogEntry[] }): JSX.Element {
  const rows = all.toSorted(order.value === 'slow' ? slowestFirst : newestFirst),
    max = Math.max(1, ...all.map((e) => timeOf(e)));
  return (
    <div class="jw-list">
      <OrderPick />
      <div class="jw-scroll">
        {rows.map((e) => (
          <Row key={`${e.id}-${e.end}`} e={e} max={max} />
        ))}
      </div>
    </div>
  );
}
