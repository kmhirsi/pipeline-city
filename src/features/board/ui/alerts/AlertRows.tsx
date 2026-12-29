// The alerts of one mark in full, each a button.
import type { JSX } from 'preact';
import { fixOf } from '@/features/economy/ui/progress/next/alertWords';
import type { Alert } from '../../sim/alerts/types';
import { alertId } from '../../sim/alerts/words';

/** An alert in full. */
function AlertWords({ alert }: { alert: Alert }): JSX.Element {
  return (
    <span class="al-words">
      <b>{alert.title}</b>
      <span>{alert.text}</span>
      {fixOf(alert) !== '' && <em>{fixOf(alert)}</em>}
    </span>
  );
}

export const AlertRows = ({ own, onPick }: { own: readonly Alert[]; onPick: (a: Alert) => void }): JSX.Element => (
  <>
    {own.map((a) => (
      <button
        key={alertId(a)}
        type="button"
        class={`al-row ${a.level}`}
        onClick={() => {
          onPick(a);
        }}
      >
        <AlertWords alert={a} />
      </button>
    ))}
  </>
);
