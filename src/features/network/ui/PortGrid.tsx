// The port table for a rack full of machines: a line for each machine and a column for each type of client, so that it grows down and not to the side.

import type { JSX } from 'preact';
import { fmtMoney } from '@/core/ui/logic';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineSummary } from '@/worker/protocol';
import type * as model from './portTableModel';

interface Props {
  rows: readonly model.PortRow[];
  machines: readonly MachineSummary[];
  /** A type can go to several machines. */
  shared: boolean;
  onPick: (row: model.PortRow, machine: number) => void;
}

function Mark({ row, at, shared, onPick }: { row: model.PortRow; at: number } & Omit<Props, 'rows' | 'machines'>) {
  const cell = row.cells[at];
  if (!cell) {
    return null;
  }
  const { on, name, lacks, fit, machine } = cell;
  return (
    <button
      type="button"
      class={`pt-cell ${on ? 'on' : ''} ${shared ? 'many' : ''}`}
      data-cue="ui_tab_switch"
      aria-pressed={on}
      aria-label={`${row.name} clients to ${name}. ${fit}`}
      title={fit}
      onClick={() => {
        onPick(row, machine);
      }}
    >
      <i class="pt-dot" aria-hidden="true" />
      <span class={`pt-fit ${lacks.length > 0 ? 'lacks' : ''}`}>{fit}</span>
    </button>
  );
}

function Machine({ m }: { m: MachineSummary }) {
  const { word, tone } = machineWord(m);
  return (
    <div class="pt-pc" data-tone={tone} title={m.offline === null ? undefined : `Offline: ${m.offline}`}>
      <b>{m.name}</b>
      <span class="pt-word">{word}</span>
      <span class="pt-pay">{fmtMoney(m.incomePerMinute)}</span>
    </div>
  );
}

export function PortGrid({ rows, machines, shared, onPick }: Props): JSX.Element {
  return (
    <div class="pt-grid">
      <div class="pt-line pt-tops">
        <span class="pt-pay">Last minute</span>
        {rows.map((r) => (
          <span key={r.client} title={r.wants}>
            <b>{r.name}</b>
            <small>port {r.port}</small>
            <em class={r.to.startsWith('Shared') ? 'on' : ''}>{r.to}</em>
          </span>
        ))}
      </div>
      {machines.map((m, at) => (
        <div class="pt-line" key={m.id}>
          <Machine m={m} />
          {rows.map((row) => (
            <Mark key={row.client} row={row} at={at} shared={shared} onPick={onPick} />
          ))}
        </div>
      ))}
    </div>
  );
}
