// The port table for a rack full of machines: a line for each machine and a column for each type of client, so that it grows down and not to the side.

import type { JSX } from 'preact';
import { fmtMoney } from '@/core/ui/logic';
import { machineWord } from '@/core/ui/logicMachine';
import { TYPE_ICON } from '@/features/business/ui/glyphs';
import { Glyph } from '@/features/business/ui/parts';
import type { MachineSummary } from '@/worker/protocol';
import type { Split } from '../sim/split';
import { DrainLink } from './DrainButton';
import type * as model from './portTableModel';
import { isSuggested } from './trafficModel';

interface Props {
  rows: readonly model.PortRow[];
  machines: readonly MachineSummary[];
  /** A type can go to several machines. */
  shared: boolean;
  split: Split | undefined;
  onPick: (row: model.PortRow, machine: number) => void;
}

function Mark({
  row,
  at,
  shared,
  split,
  onPick,
}: { row: model.PortRow; at: number } & Omit<Props, 'rows' | 'machines'>) {
  const cell = row.cells[at];
  if (!cell) {
    return null;
  }
  const { on, name, lacks, fit, machine } = cell,
    tip = isSuggested(split, row.client, machine);
  return (
    <button
      type="button"
      class={`pt-cell ${on ? 'on' : ''} ${shared ? 'many' : ''} ${tip ? 'tip' : ''}`}
      data-cue="ui_tab_switch"
      aria-pressed={on}
      aria-label={`${row.name} clients to ${name}. ${fit}${tip ? ', suggested' : ''}`}
      title={tip ? `${fit}. Suggested` : fit}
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
      <DrainLink m={m} />
    </div>
  );
}

export function PortGrid({ rows, machines, shared, split, onPick }: Props): JSX.Element {
  return (
    <div class="pt-grid">
      <div class="pt-line pt-tops">
        <span class="pt-pay">Last minute</span>
        {rows.map((r) => (
          <span key={r.client} title={`${r.wants}. Port ${r.port} of the router`}>
            <Glyph name={TYPE_ICON[r.client]} size={18} />
            <b>{r.name}</b>
            <em class={r.to.startsWith('Shared') ? 'on' : ''}>{r.to}</em>
          </span>
        ))}
      </div>
      {machines.map((m, at) => (
        <div class="pt-line" key={m.id}>
          <Machine m={m} />
          {rows.map((row) => (
            <Mark key={row.client} row={row} at={at} shared={shared} split={split} onPick={onPick} />
          ))}
        </div>
      ))}
    </div>
  );
}
