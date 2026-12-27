import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { fmtBytes } from '@/features/os/ui/osrows';
import type { DriveSetSnap, Snapshot, StorageSnap } from '@/worker/game/types';
import { bayRows, lostWith, setView, setWhy } from './bays';
import type * as bays from './bays';

// The drive bays of a server, on the OS window's disk page (../STORAGE.md): what is in each bay, the sets of its storage controller, and the hot spares. A PC has none.

/** What the player does with the bays; the window sends them to the worker. */
export interface BayActions {
  make: (order: { kind: DriveSetSnap['kind']; bays: string[]; confirm: boolean }) => void;
  drop: (id: string, confirm: boolean) => void;
  spare: (bay: string, on: boolean) => void;
}

/** A button that asks once more when data would be lost. */
function AskButton({
  label,
  ask,
  why,
  help,
  run,
}: {
  label: string;
  ask: string | null;
  why: string | null;
  help: string;
  run: (confirm: boolean) => void;
}) {
  const [armed, setArmed] = useState(false),
    asks = armed && ask !== null;
  return (
    <button
      type="button"
      class={`chip ${asks ? 'bad' : 'ok'}`}
      disabled={why !== null}
      title={why ?? help}
      onClick={() => {
        setArmed(!asks);
        if (asks || ask === null) {
          run(ask !== null);
        }
      }}
    >
      {asks ? ask : label}
    </button>
  );
}

const datasets = (n: number): string => `${n} dataset${n === 1 ? '' : 's'}`;

function SetCard({ set, d, act }: { set: DriveSetSnap; d: StorageSnap | undefined; act: BayActions }) {
  const view = setView(set),
    lost = d?.format.datasets ?? 0;
  return (
    <div class="os-alloc">
      <div class="kv">
        <span>
          {set.name}: {set.bays.length} drives as one
        </span>
        <b class={`bay-${view.tone}`}>{view.word}</b>
      </div>
      <div class="mute sub">
        {view.text} It reads for {Math.max(1, Math.round(set.readRate))} client{Math.round(set.readRate) > 1 ? 's' : ''}{' '}
        at a time.
      </div>
      <div class="os-actions">
        <AskButton
          label="Take apart"
          ask={lost > 0 && set.state !== 'failed' ? `Lose ${datasets(lost)}?` : null}
          why={set.hasOs ? 'The OS is on this set. Uninstall the OS first.' : null}
          help="Its drives are single and empty again."
          run={(confirm) => {
            act.drop(set.id, confirm);
          }}
        />
      </div>
    </div>
  );
}

function Bay({ row, picked, toggle, act }: { row: bays.BayRow; picked: boolean; toggle: () => void; act: BayActions }) {
  const taken = row.drive !== null && row.drive.bay?.role !== 'spare' && row.pick !== null;
  return (
    <div class={`bay-row${row.drive ? '' : ' off'}`}>
      <label class="bay-pick" title={row.pick ?? 'Pick it for a set'}>
        <input type="checkbox" data-cue="ui_toggle" checked={picked} disabled={row.pick !== null} onChange={toggle} />
        <b>{row.label}</b>
      </label>
      <span>{row.drive ? `${row.drive.name}, ${fmtBytes(row.drive.capacityBytes)}` : ''}</span>
      <span class={`bay-${row.tone}`}>{row.text}</span>
      <button
        type="button"
        class={`chip ${row.spare ? 'ok' : 'idle'}`}
        data-cue="ui_toggle"
        aria-pressed={row.spare}
        disabled={taken || row.drive?.hasOs === true}
        title="A hot spare waits in its bay. It takes the place of the next drive of a set that dies, by itself."
        onClick={() => {
          act.spare(row.bay, !row.spare);
        }}
      >
        Spare
      </button>
    </div>
  );
}

const KINDS: { kind: DriveSetSnap['kind']; label: string; help: string }[] = [
  {
    kind: 'mirror',
    label: 'Make a mirror',
    help: 'Two drives hold the same data. It reads twice as much at a time, and one drive can fail.',
  },
  {
    kind: 'parity',
    label: 'Make a parity set',
    help: 'Three drives or more. One drive of room protects the others. Reads are fast, small writes are slow.',
  },
];

/** What the picked drives can become. `done`: they are a set now. */
function SetButtons({ chosen, act, done }: { chosen: readonly bays.BayRow[]; act: BayActions; done: () => void }) {
  const drives = chosen.flatMap((r) => (r.drive ? [r.drive] : [])),
    names = chosen.map((r) => r.bay);
  return (
    <div class="os-actions">
      {KINDS.map(({ kind, label, help }) => {
        const lost = lostWith(kind, drives);
        return (
          <AskButton
            key={`${kind} ${names.join(' ')}`}
            label={label}
            ask={lost > 0 ? `Lose ${datasets(lost)}?` : null}
            why={setWhy(kind, drives)}
            help={help}
            run={(confirm) => {
              act.make({ kind, bays: names, confirm });
              done();
            }}
          />
        );
      })}
    </div>
  );
}

/** The bays, with what the picked drives can become. */
export function DriveBays({ s, act }: { s: Snapshot; act: BayActions }): JSX.Element | null {
  const [picked, setPicked] = useState<readonly string[]>([]),
    rows = bayRows(s),
    chosen = rows.filter((r) => r.pick === null && picked.includes(r.bay));
  if (rows.length === 0) {
    return null;
  }
  return (
    <section class="os-wide">
      <h3>Drive bays</h3>
      <div class="mute sub">
        Drives go in and out while the server runs. Pick drives of one model to make a set: the OS sees it as one drive.
      </div>
      <div class="bay-list">
        {rows.map((row) => (
          <Bay
            key={row.bay}
            row={row}
            act={act}
            picked={chosen.includes(row)}
            toggle={() => {
              setPicked(picked.includes(row.bay) ? picked.filter((b) => b !== row.bay) : [...picked, row.bay]);
            }}
          />
        ))}
      </div>
      <SetButtons
        chosen={chosen}
        act={act}
        done={() => {
          setPicked([]);
        }}
      />
      <div class="bay-sets">
        {(s.driveSets ?? []).map((set) => (
          <SetCard key={set.id} set={set} d={s.storage.find((d) => d.deviceId === set.id)} act={act} />
        ))}
      </div>
    </section>
  );
}
