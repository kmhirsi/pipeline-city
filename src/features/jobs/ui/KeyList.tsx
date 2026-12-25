// The list of the USB keys beside the PC: one row a key, and a click on a row plugs it.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { keyListOpen } from '@/app/statusOverlay';
import { listPlace } from '@/features/board/ui/status/statusPlace';
import * as follow from '@/features/board/ui/status/useFollow';
import type { Snapshot } from '@/worker/game/game';
import { heapRect } from './heapRect';
import { heldKey, pickKey } from './heldKey';
import * as rows from './keyRows';

function Row({ row, onPick }: { row: rows.KeyRow; onPick: () => void }) {
  return (
    <li>
      <button
        type="button"
        class="kh-row"
        disabled={row.blocked}
        onClick={() => {
          pickKey(row.id);
          onPick();
        }}
      >
        <span class="kh-name">
          {row.name}
          {row.next && <em>Next</em>}
        </span>
        <span class={`kh-note ${row.late ? 'late' : ''}`}>{row.note}</span>
        <span class="kh-pay">{row.pay}</span>
      </button>
    </li>
  );
}

interface KeyListProps {
  s: Snapshot;
  /** The world id of the PC the list must not cover. */
  beside: string;
  onPick: () => void;
}

export function KeyList({ s, beside, onPick }: KeyListProps): JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const place = useMemo<follow.Place>(
    () => (size, room) => {
      const heap = heapRect();
      return heap
        ? listPlace(heap, size, {
            ...room,
            pc: follow.shownRect(beside),
            pill: follow.placedBox('kh-pill'),
            monitor: follow.shownRect('monitor'),
          })
        : null;
    },
    [beside],
  );
  follow.useFollow(box, place);
  // (the tooltip of the heap would say the same again)
  useEffect(() => {
    keyListOpen.value = true;
    return () => {
      keyListOpen.value = false;
    };
  }, []);
  const note = rows.keyNote(s);
  return (
    <div ref={box} class="st-at kh-list k-plate">
      {note !== null && <p class="kh-head">{note}</p>}
      <ul class="kh-rows" aria-label="Keys on the desk">
        {rows.keyRows(s, heldKey.value).map((r) => (
          <Row key={r.id} row={r} onPick={onPick} />
        ))}
      </ul>
    </div>
  );
}
