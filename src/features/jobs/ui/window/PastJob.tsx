// One job of the history: what it earned, where its time went and what held it up.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney, fmtTicks } from '@/core/ui/logic';
import { picked } from '@/core/ui/panels/logState';
import * as joblog from '../../sim/joblog';
import { Inside, TimeSplit } from './bars';
import { openPage } from './goTo';
import { hasPage, nameOf } from './names';

function Ways({ kind }: { kind: string }): JSX.Element {
  return (
    <div class="jw-ways">
      <button
        type="button"
        class="k-btn sm"
        onClick={() => {
          picked.value = null;
        }}
      >
        All jobs
      </button>
      {hasPage(kind) && (
        <button
          type="button"
          class="k-btn sm"
          onClick={() => {
            openPage(kind);
          }}
        >
          <Icon name="book" size={14} /> Almanac
        </button>
      )}
    </div>
  );
}

export function PastJob({ e }: { e: joblog.JobLogEntry }): JSX.Element {
  const p = joblog.phasesOf(e),
    v = joblog.verdictOf(e),
    done = e.outcome === 'done';
  return (
    <div class="jw-main">
      <h3 class="jw-took">
        {nameOf(e.type)} #{e.id} <b>{done ? fmtTicks(p.total) : v.tag}</b>
        {done && <span class="v ok">+{fmtMoney(e.payout)}</span>}
        {done && e.late && (
          <span class="jw-says slow">
            <Icon name="warn" size={15} /> Late
          </span>
        )}
      </h3>
      {done && <TimeSplit p={p} />}
      <p class="jw-why">
        {v.text} {v.hint}
      </p>
      {e.gpu !== true && <Inside win={e.win} />}
      <Ways kind={e.type} />
    </div>
  );
}
