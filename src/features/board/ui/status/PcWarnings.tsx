// The warnings beside the case: one short line each. The pointer or the focus on a line shows its cause and its fix.
import type { JSX } from 'preact';
import { useId, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '@/core/ui/kit/Icons';
import { overlaps } from '@/core/ui/place';
import { openMachine } from '@/core/ui/state';
import type { Alert } from '../../sim/alerts/types';
import { alertId } from '../../sim/alerts/words';
import { pickAlert } from '../alerts/pickAlert';
import { hangPlace, warningsPlace } from './statusPlace';
import * as follow from './useFollow';

/** More lines than this are folded into one that opens the Machine panel. */
const MAX_LINES = 5;

function Line({ warning }: { warning: Alert }) {
  const [tip, setTip] = useState(false),
    id = useId();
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
      </button>
      {tip && (
        <div class="st-tip k-plate" id={id} role="tooltip">
          <p>{warning.text}</p>
          {warning.fix !== '' && <p class="st-fix">{warning.fix}</p>}
        </div>
      )}
    </li>
  );
}

interface PcWarningsProps {
  warnings: readonly Alert[];
  /** The world id of the case. */
  anchor: string;
  /** The case view; else the room view, where the monitor stays clear. */
  near: boolean;
}

export function PcWarnings({ warnings, anchor, near }: PcWarningsProps): JSX.Element {
  const box = useRef<HTMLUListElement>(null);
  const place = useMemo<follow.Place>(
    () => (size, room) => {
      const at = follow.shownRect(anchor),
        tag = follow.placedBox('st-tag'),
        // (the case view is about the PC: there the warnings may stand over the monitor, as they always show)
        monitor = near ? null : follow.shownRect('monitor'),
        hangs = anchor.startsWith('rack.') ? hangPlace(tag, size, room) : null,
        to = hangs ?? (at ? warningsPlace(at, size, { ...room, tag, monitor, card: follow.guideBox() }) : null);
      if (to && at) {
        // (the tip opens away from the case, or under its line when the screen ends there or the box is over the case: beside it is the monitor)
        const right = to.x >= at.x + at.w,
          left = right ? room.free.x + room.free.w - to.x - size.w : to.x - room.free.x;
        box.current?.classList.toggle('right', right);
        box.current?.classList.toggle('under', overlaps({ ...to, ...size }, at) || left < size.w);
      }
      return to;
    },
    [anchor, near],
  );
  follow.useFollow(box, place);
  const lines = warnings.length > MAX_LINES ? warnings.slice(0, MAX_LINES - 1) : warnings,
    more = warnings.length - lines.length;
  return (
    <ul ref={box} class="st-at st-warnings">
      {lines.map((w) => (
        <Line key={alertId(w)} warning={w} />
      ))}
      {more > 0 && (
        <li>
          <button
            type="button"
            class="st-warn k-plate more"
            onClick={() => {
              openMachine('overview');
            }}
          >
            {more} more in Machine
          </button>
        </li>
      )}
    </ul>
  );
}
