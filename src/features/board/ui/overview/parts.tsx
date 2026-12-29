// The blocks of the Overview tab: the other warnings, the processor's time as one bar, and the parts.
import type { JSX } from 'preact';
import { selected } from '@/app/hover';
import { Icon } from '@/core/ui/kit/Icons';
import { fixOf } from '@/features/economy/ui/progress/next/alertWords';
import type { Alert } from '../../sim/alerts/types';
import { alertId } from '../../sim/alerts/words';
import { pickAlert } from '../alerts/pickAlert';
import type { PerfRow } from '../perf/perfItems';
import type { PartRow } from './rowsModel';

/** The warnings that the first line does not speak of. A press shows the place, as on the tag's list. */
export function Warnings({ alerts }: { alerts: readonly Alert[] }): JSX.Element | null {
  return alerts.length === 0 ? null : (
    <section>
      <h3>{alerts.length === 1 ? 'One more warning' : `${alerts.length} more warnings`}</h3>
      <ul class="ov-warns">
        {alerts.map((a) => (
          <li key={alertId(a)}>
            <button
              type="button"
              class={a.level}
              data-cue="ui_click"
              title={a.text}
              onClick={() => {
                pickAlert(a);
              }}
            >
              <Icon name="warn" size={16} />
              <span>
                <b>{a.title}</b>
                {fixOf(a) !== '' && <small>{fixOf(a)}</small>}
              </span>
              <Icon name="next" size={14} />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where the processor's time goes: the work in colour, each wait in its own shade, and the words of the parts that are big enough to see. */
export function TimeBar({ time, idle }: { time: readonly PerfRow[]; idle: boolean }): JSX.Element {
  const shown = time.filter((r) => (r.share ?? 0) >= 0.01);
  return (
    <section>
      <h3>Where the processor&apos;s time goes</h3>
      {idle || shown.length === 0 ? (
        <p class="ov-none">It has no job to run now.</p>
      ) : (
        <>
          <div class="ov-time" aria-hidden="true">
            {shown.map((r) => (
              <i key={r.key} data-time={r.key} style={{ flexGrow: r.share ?? 0 }} />
            ))}
          </div>
          <ul class="ov-key">
            {shown.map((r) => (
              <li key={r.key} data-time={r.key}>
                {r.label} <b>{r.text}</b>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Row({ row }: { row: PartRow }): JSX.Element {
  const { pick, icon, name, num, unit, bar, caption, slow, tempC, heat } = row;
  return (
    <li>
      <button
        type="button"
        class={slow ? 'slow' : ''}
        data-cue="ui_click"
        title={`${caption}. Click for its card.`}
        disabled={pick === null}
        onClick={() => {
          selected.value = pick;
        }}
      >
        <Icon name={icon} size={17} />
        <span class="ov-name">{name}</span>
        <span class="ov-use">
          <i>{bar !== null && <u style={{ width: `${Math.round(Math.min(1, bar) * 100)}%` }} />}</i>
        </span>
        <span class={`ov-num ${bar === null ? 'rest' : ''}`}>
          {num} {unit !== '' && <small>{unit}</small>}
        </span>
        <span class={`ov-temp ${heat}`}>{tempC !== null && `${tempC}°`}</span>
      </button>
    </li>
  );
}

export function Parts({ rows }: { rows: readonly PartRow[] }): JSX.Element {
  return (
    <section>
      <h3>What each part does</h3>
      <ul class="ov-parts">
        {rows.map((r) => (
          <Row key={r.id} row={r} />
        ))}
      </ul>
    </section>
  );
}
