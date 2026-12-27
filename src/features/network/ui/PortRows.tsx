// The rows of the port table: which machine each type of client goes to, and a click that changes it.

import type { JSX } from 'preact';
import { setGroup, setPort } from '@/app/commands';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { PortGrid } from './PortGrid';
import { PortHeads } from './PortHead';
import * as model from './portTableModel';
import { isWide } from './portWide';

const pickOne = (row: model.PortRow, machine: number): void => {
  setPort(row.client, machine);
};
const pickMore = (row: model.PortRow, machine: number): void => {
  setGroup(row.client, model.groupAfter(row, machine));
};

function Choice({ row, cell, shared }: { row: model.PortRow; cell: model.PortCell; shared: boolean }) {
  const { lacks, fit, on, machine, name } = cell;
  return (
    <button
      type="button"
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a cell with two lines: a radio input takes no text
      role={shared ? 'checkbox' : 'radio'}
      class={`pt-cell ${on ? 'on' : ''} ${shared ? 'many' : ''}`}
      data-cue="ui_tab_switch"
      aria-checked={on}
      aria-label={`${row.name} clients to ${name}. ${fit}`}
      onClick={() => {
        (shared ? pickMore : pickOne)(row, machine);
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

function ClientRow({ row, shared }: { row: model.PortRow; shared: boolean }) {
  return (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="pt-row" role={shared ? 'group' : 'radiogroup'} aria-label={`${row.name} clients`}>
      <div class="pt-type">
        <b>{row.name}</b>
        <span class="pt-port">port {row.port}</span>
        <span class="pt-wants">{row.wants}</span>
      </div>
      {row.cells.map((cell) => (
        <Choice key={cell.machine} row={row} cell={cell} shared={shared} />
      ))}
    </div>
  );
}

/** `shared`: a type can go to several machines, by the load balancer. */
export function PortRows({
  s,
  machines,
  shared,
}: {
  s: Snapshot;
  machines: readonly MachineSummary[];
  shared: boolean;
}): JSX.Element {
  const rows = model.portRows(machines, s.rackNet?.balancer?.out);
  if (isWide(machines)) {
    return <PortGrid rows={rows} machines={machines} shared={shared} onPick={shared ? pickMore : pickOne} />;
  }
  return (
    <>
      <PortHeads machines={machines} />
      {rows.map((row) => (
        <ClientRow key={row.client} row={row} shared={shared} />
      ))}
    </>
  );
}
