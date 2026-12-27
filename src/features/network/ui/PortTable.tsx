// The router's port table: five types of client, each sent to one machine by hand. It opens from the router's card, the PC's tag and the Machine drawer,
// once there is a router and a second machine (`portTableReady`).
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { machinesView, several } from '@/app/machinesView';
import { setPort } from '@/app/commands';
import { snapshot } from '@/app/store';
import { PanelHead } from '@/core/ui/kit/Panel';
import { asWord } from '@/core/ui/logicPlain';
import { PortHeads } from './PortHead';
import * as model from './portTableModel';
import { closePorts, portsOpen } from './portTableState';

type Row = ReturnType<typeof model.portRows>[number];
type Cell = Row['cells'][number];

function Choice({ row, cell }: { row: Row; cell: Cell }) {
  const { lacks, on, machine, name } = cell;
  const fit = lacks.length === 0 ? 'Ready' : asWord(lacks.join(', '));
  return (
    <button
      type="button"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a cell with two lines: a radio input takes no text
      role="radio"
      class={`pt-cell ${on ? 'on' : ''}`}
      data-cue="ui_tab_switch"
      aria-checked={on}
      aria-label={`${row.name} clients to ${name}. ${fit}`}
      onClick={() => {
        setPort(row.client, machine);
      }}
    >
      <span class="pt-to">
        <i class="pt-dot" aria-hidden="true" />
        {name}
      </span>
      <span class={`pt-fit ${lacks.length > 0 ? 'lacks' : ''}`}>{fit}</span>
    </button>
  );
}

function ClientRow({ row }: { row: Row }) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="pt-row" role="radiogroup" aria-label={`${row.name} clients`}>
      <div class="pt-type">
        <b>{row.name}</b>
        <span class="pt-port">port {row.port}</span>
        <span class="pt-wants">{row.wants}</span>
      </div>
      {row.cells.map((cell) => (
        <Choice key={cell.machine} row={row} cell={cell} />
      ))}
    </div>
  );
}

const onEscape = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    closePorts();
  }
};

function listenEscape(): () => void {
  globalThis.addEventListener('keydown', onEscape);
  return () => {
    globalThis.removeEventListener('keydown', onEscape);
  };
}

export function PortTable(): JSX.Element | null {
  const router = snapshot.value?.net.router ?? null;
  const open = portsOpen.value && several.value && router !== null;
  useEffect(() => (open ? listenEscape() : undefined), [open]);
  if (!open) {
    return null;
  }
  const { machines } = machinesView.value;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a click on the backdrop closes; Esc is the keyboard way
    <div
      class="modal-back k-win-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closePorts();
        }
      }}
    >
      <div
        class="card ports k-win k-plate lit"
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label="Port table"
        style={{ '--pcs': machines.length }}
      >
        <PanelHead
          icon="router"
          title="Port table"
          sub={`${router.name}: which PC gets which clients`}
          closeLabel="Close port table"
          onClose={closePorts}
        />
        <Rows machines={machines} />
        <footer class="k-foot pt-foot">
          The router reads the port of a client and nothing else. It does not see that a PC is busy or off.
        </footer>
      </div>
    </div>
  );
}

function Rows({ machines }: Parameters<typeof PortHeads>[0]) {
  return (
    <div class="k-win-body pt-body">
      <PortHeads machines={machines} />
      {model.portRows(machines).map((row) => (
        <ClientRow key={row.client} row={row} />
      ))}
    </div>
  );
}
