// The history as a whole: the average job, the kinds of job, and the contracts that ended.
import type { JSX } from 'preact';
import { fmtTicks } from '@/core/ui/logic';
import { endedDeals } from '@/features/economy/ui/progress/endedDeals';
import type { Snapshot } from '@/worker/protocol';
import * as joblog from '../../sim/joblog';
import { KindArt } from './art';
import { Inside, TimeBar, TimeSplit } from './bars';
import { openPage } from './goTo';
import { hasPage, nameOf, sumOf } from './names';

type Kind = ReturnType<typeof joblog.byKind>[number];

const saysOf = ({ type, n, late, lost }: Kind): string =>
  `${nameOf(type)}: ${n} done${late > 0 ? `, ${late} late` : ''}${lost > 0 ? `, ${lost} lost` : ''}. Open its page in the almanac`;

/** The kinds of job, the ones that took the most time first. A press opens the almanac at the kind. */
function Kinds({ all }: { all: joblog.JobLogEntry[] }): JSX.Element {
  const kinds = joblog.byKind(all),
    max = Math.max(1, ...kinds.map((k) => sumOf(k)));
  return (
    <section class="jw-kinds">
      <h3>By kind of job</h3>
      {kinds.map((k) => (
        <button
          type="button"
          class="jw-job"
          key={k.type}
          disabled={!hasPage(k.type)}
          title={saysOf(k)}
          onClick={() => {
            openPage(k.type);
          }}
        >
          <KindArt kind={k.type} />
          <span class="nm">{nameOf(k.type)}</span>
          <span class="x">{k.n > 0 ? k.n : ''}</span>
          <TimeBar p={k} max={max} />
          <span class="v">{k.n > 0 ? fmtTicks(sumOf(k)) : `${k.lost} lost`}</span>
        </button>
      ))}
    </section>
  );
}

export function EndedDeals({ s }: { s: Snapshot }): JSX.Element | null {
  const rows = endedDeals(s.jobLog ?? [], s.orders);
  return rows.length === 0 ? null : (
    <section class="jw-kinds jw-ended">
      <h3>Contracts</h3>
      {rows.map((d) => (
        <div class="jw-job" key={d.key} title={d.more}>
          <KindArt kind={d.kind} />
          <span class="nm">{d.title}</span>
          <span class={`jw-says ${d.good ? 'ok' : 'no'}`}>{d.how}</span>
          <span class="v">{d.pay}</span>
        </div>
      ))}
    </section>
  );
}

const why = (v: joblog.Verdict): string => (v.hint === '' ? v.text : v.hint);

export function Average({ all, s }: { all: joblog.JobLogEntry[]; s: Snapshot }): JSX.Element {
  const a = joblog.aggregate(all);
  return (
    <div class="jw-main">
      {a.n > 0 && (
        <>
          <h3 class="jw-took">
            An average job takes <b>{fmtTicks(sumOf(a))}</b>
          </h3>
          <TimeSplit p={a} />
          <p class="jw-why">{why(a.verdict)}</p>
          <Inside win={a.win} />
        </>
      )}
      <Kinds all={all} />
      <EndedDeals s={s} />
    </div>
  );
}
