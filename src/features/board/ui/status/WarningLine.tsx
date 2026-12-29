// One line of the warnings beside the case. The pointer or the focus on it shows the cause and the fix; a click opens the card of the part.
import type { JSX } from 'preact';
import { useId, useState } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import { fixOf } from '@/features/economy/ui/progress/next/alertWords';
import { pickAlert } from '../alerts/pickAlert';
import type * as lines from './warningLines';

export function WarningLine({ line }: { line: lines.WarningLine }): JSX.Element {
  const [tip, setTip] = useState(false),
    id = useId(),
    { first: warning, count } = line;
  const show = (): void => {
      setTip(true);
    },
    hide = (): void => {
      setTip(false);
    };
  return (
    <li>
      <button
        type="button"
        class={`st-warn k-plate ${warning.level}`}
        aria-describedby={tip ? id : undefined}
        onPointerEnter={show}
        onPointerLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={() => {
          pickAlert(warning);
        }}
      >
        <Icon name="warn" size={20} />
        {warning.title}
        {count > 1 && <span class="st-times">×{count}</span>}
      </button>
      {tip && (
        <div class="st-tip k-plate" id={id} role="tooltip">
          <p>{warning.text}</p>
          {fixOf(warning) !== '' && <p class="st-fix">{fixOf(warning)}</p>}
        </div>
      )}
    </li>
  );
}
