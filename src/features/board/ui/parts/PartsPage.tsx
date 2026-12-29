// The Parts tab of the Machine window (docs/UI.md "The Machine window"): every place of the machine in a row, with the part in it, and what fits there under one press.
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { selected } from '@/app/hover';
import { cancelSwap } from '@/app/store';
import type { Snapshot } from '@/worker/game/types';
import { placeRows, rowGroups } from './partsRows';
import type * as rowTypes from './partsRows';
import { PlaceSheet } from './PlaceSheet';
// oxlint-disable-next-line import/no-unassigned-import -- the styles of the tab
import './parts.css';

/** The word of the press on a closed row. */
function verbOf({ name, kind, dev }: rowTypes.PlaceRow): string {
  if (name === null) {
    return 'Add';
  }
  return kind === 'radiator' && dev ? 'Move' : 'Swap';
}

interface RowProps {
  s: Snapshot;
  row: rowTypes.PlaceRow;
  open: boolean;
  onOpen: (id: string | null) => void;
}

function Undo({ invId }: { invId: string }): JSX.Element {
  return (
    <button
      type="button"
      class="k-btn sm"
      data-cue="ui_back"
      title="Nothing is changed"
      onClick={() => {
        cancelSwap(invId);
      }}
    >
      Undo
    </button>
  );
}

function Row({ s, row, open, onOpen }: RowProps): JSX.Element {
  const { id, label, name, notes, tempC, waits } = row;
  return (
    <li class={`${open ? 'open' : ''} ${waits ? 'waits' : ''}`} data-place={id}>
      <div class="mp-row">
        <span class="mp-place">{label}</span>
        <span class="mp-part">
          {name === null ? <i>free place</i> : <b>{name}</b>}
          {notes.map((n) => (
            <small key={n.text} class={n.tone}>
              {n.text}
            </small>
          ))}
          {waits && <small class="warn">{waits.text}</small>}
        </span>
        <span class="mp-temp">{tempC !== null && `${tempC}°`}</span>
        {waits ? (
          <Undo invId={waits.invId} />
        ) : (
          <button
            type="button"
            class="k-btn sm"
            data-cue="ui_click"
            aria-expanded={open}
            aria-label={`${open ? 'Close' : verbOf(row)}: ${label}`}
            onClick={() => {
              onOpen(open ? null : id);
            }}
          >
            {open ? 'Close' : verbOf(row)}
          </button>
        )}
      </div>
      {open && !waits && <PlaceSheet s={s} row={row} />}
    </li>
  );
}

/** Equal places as one row. Free ones take a part at once; equal parts come apart, so that the player says which one. */
function Many({ s, group, open, onOpen, onSplit }: ManyProps): JSX.Element | null {
  const { label, rows } = group,
    [first] = rows;
  if (first === undefined) {
    return null;
  }
  if (first.name === null) {
    return <Row s={s} row={{ ...first, label: `${label}, ${rows.length} free` }} open={open} onOpen={onOpen} />;
  }
  const temps = rows.flatMap((r) => r.tempC ?? []);
  return (
    <li>
      <div class="mp-row">
        <span class="mp-place">{label}</span>
        <span class="mp-part">
          <b>
            {first.name} ×{rows.length}
          </b>
        </span>
        <span class="mp-temp">{temps.length > 0 && `${Math.max(...temps)}°`}</span>
        <button type="button" class="k-btn sm" data-cue="ui_click" aria-label={`Each one: ${label}`} onClick={onSplit}>
          Each
        </button>
      </div>
    </li>
  );
}
interface ManyProps extends Omit<RowProps, 'row'> {
  group: rowTypes.RowGroup;
  onSplit: () => void;
}

/** The system and the cables: their own cards change them. */
function Others({ s }: { s: Snapshot }): JSX.Element {
  const loose = s.cables.filter((c) => !c.connected && c.blocked === undefined),
    plugged = s.cables.filter((c) => c.connected).length,
    [first] = loose;
  return (
    <>
      <li>
        <div class="mp-row">
          <span class="mp-place">System</span>
          <span class="mp-part">{s.os ? <b>{s.os.name}</b> : <i>none</i>}</span>
          <span class="mp-temp" />
          <button
            type="button"
            class="k-btn sm"
            data-cue="ui_click"
            aria-label="Show: System"
            onClick={() => {
              selected.value = 'os';
            }}
          >
            Show
          </button>
        </div>
      </li>
      <li>
        <div class="mp-row">
          <span class="mp-place">Cables</span>
          <span class="mp-part">
            <b>{plugged} plugged in</b>
            {loose.length > 0 && <small class="warn">{loose.length} out</small>}
          </span>
          <span class="mp-temp" />
          {first && (
            <button
              type="button"
              class="k-btn sm"
              data-cue="ui_click"
              aria-label={`Show: ${first.name}`}
              onClick={() => {
                selected.value = `cable.${first.id}`;
              }}
            >
              Show
            </button>
          )}
        </div>
      </li>
    </>
  );
}

export function PartsPage({ s }: { s: Snapshot }): JSX.Element {
  const [open, setOpen] = useState<string | null>(null),
    [split, setSplit] = useState<readonly string[]>([]),
    groups = rowGroups(placeRows(s));
  return (
    <ul class="mp">
      {groups.flatMap((g) => {
        const [only, ...more] = g.rows;
        if (only && (more.length === 0 || split.includes(g.id))) {
          return g.rows.map((r) => <Row key={r.id} s={s} row={r} open={open === r.id} onOpen={setOpen} />);
        }
        return (
          <Many
            key={g.id}
            s={s}
            group={g}
            open={open === only?.id}
            onOpen={setOpen}
            onSplit={() => {
              setSplit([...split, g.id]);
            }}
          />
        );
      })}
      <Others s={s} />
    </ul>
  );
}
