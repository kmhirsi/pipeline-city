// The Traffic window while the router shares all clients: how busy each machine is, and who takes each type of client.

import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineSummary } from '@/worker/protocol';
import { DrainLink } from './DrainButton';
import { portRows } from './portTableModel';
import * as model from './trafficModel';
import { TypeName } from './TypeName';

/** How busy a machine is, with its state. */
function Load({ m }: { m: MachineSummary }): JSX.Element {
  const { word, tone } = machineWord(m),
    busy = `${Math.round(Math.min(1, m.load) * 100)}%`; // (a core with two threads counts for more than one)
  return (
    <li class="pt-pc" data-tone={tone} title={m.offline === null ? undefined : `Offline: ${m.offline}`}>
      <b>{m.name}</b>
      <span class="pt-word">{word}</span>
      <span class="tr-busy">{busy} busy</span>
      <span class="tr-bar" aria-hidden="true">
        <i style={{ width: busy }} />
      </span>
      <DrainLink m={m} />
    </li>
  );
}

const MARK = { on: 'check', part: 'check', no: 'warn', off: 'warn' } as const;

function Taker({ chip: { tone, name, why } }: { chip: model.Chip }): JSX.Element {
  return (
    <li class={`tr-chip ${tone}`}>
      <Icon name={MARK[tone]} size={12} />
      <b>{name}</b>
      {why !== '' && <span>{why}</span>}
    </li>
  );
}

export function ShareRows({ machines }: { machines: readonly MachineSummary[] }): JSX.Element {
  return (
    <>
      <ul class="tr-loads" aria-label="How busy the machines are">
        {machines.map((m) => (
          <Load key={m.id} m={m} />
        ))}
      </ul>
      {portRows(machines).map((row) => (
        <section key={row.client} class="tr-row" aria-label={`${row.name} clients`}>
          <TypeName row={row} />
          <ul class="tr-chips">
            {model.chipsOf(row, machines).map((chip) => (
              <Taker key={`${chip.name} ${chip.tone} ${chip.why}`} chip={chip} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}
