// The warnings beside the case: one short line each (`WarningLine.tsx`), the same trouble at several parts on one.
import type { JSX } from 'preact';
import { useMemo, useRef } from 'preact/hooks';
import { overlaps } from '@/core/ui/place';
import { openMachine } from '@/core/ui/state';
import type { Alert } from '../../sim/alerts/types';
import { alertId } from '../../sim/alerts/words';
import { WarningLine } from './WarningLine';
import { hangPlace, warningsPlace } from './statusPlace';
import * as follow from './useFollow';
import { warningLines } from './warningLines';

/** More lines than this are folded into one that opens the Machine panel. */
const MAX_LINES = 5;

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
  const all = warningLines(warnings),
    lines = all.length > MAX_LINES ? all.slice(0, MAX_LINES - 1) : all,
    more = all.length - lines.length;
  return (
    <ul ref={box} class="st-at st-warnings">
      {lines.map((l) => (
        <WarningLine key={alertId(l.first)} line={l} />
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
