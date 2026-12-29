// Which drive holds the data of a client (choice.ts, drives.ts). It stands in the place of the lists.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { showHolder } from '../progress/holder';
import { atTop } from './atTop';
import type { Choice } from './choice';
import { choosing } from './contractsState';
import type { DriveRow } from './drives';
import { Facts } from './RowList';

const back = (): void => {
  choosing.value = null;
};
const getDrive = (): void => {
  showHolder('storage');
};

function Drive({ row, on, pick }: { row: DriveRow; on: boolean; pick: () => void }): JSX.Element {
  return (
    <label class={`cx-drive${on ? ' on' : ''}${row.why === null ? '' : ' off'}`}>
      <input type="radio" name="drive" checked={on} disabled={row.why !== null} onChange={pick} />
      <span class="cx-name">
        <b>
          {row.name} {row.best && <em>Best</em>}
        </b>
        <span>{row.sub}</span>
      </span>
      <b class={`cx-t ${row.verdict.tone}`}>{row.verdict.text}</b>
    </label>
  );
}

/** What happens then, and the buttons. `to`: when none fits, the way to a drive that does stands there. */
function Foot({ c, to }: { c: Choice; to: DriveRow | undefined }): JSX.Element {
  const go = (): void => {
    if (to) {
      c.run(to);
      back();
    }
  };
  return (
    <>
      {to && (
        <p class="cx-then">
          {c.after(to).map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
      )}
      <footer>
        <button type="button" class="k-btn sm primary" data-cue="ui_click" onClick={to ? go : getDrive}>
          {to ? `${c.verb} ${to.on}` : 'Get a drive'}
        </button>
        <button type="button" class="k-btn sm" onClick={back}>
          Back
        </button>
      </footer>
    </>
  );
}

export function DriveChooser({ c }: { c: Choice }): JSX.Element {
  const [picked, setPicked] = useState<string | null>(null),
    open = c.rows.filter((r) => r.why === null),
    to = open.find((r) => r.key === picked) ?? open[0];
  return (
    <section class="cx-choose" aria-label={c.title} ref={atTop}>
      <h3>
        {c.title} <small>{c.sub}</small>
      </h3>
      <Facts facts={c.facts} />
      <fieldset>
        <legend>{to ? 'Choose a drive, on any of your machines' : 'No drive of your machines fits now'}</legend>
        {c.rows.map((row) => (
          <Drive
            key={row.key}
            row={row}
            on={row === to}
            pick={() => {
              setPicked(row.key);
            }}
          />
        ))}
      </fieldset>
      <Foot c={c} to={to} />
    </section>
  );
}
