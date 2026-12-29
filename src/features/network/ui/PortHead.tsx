// The heads of the port table's columns: what each machine does now, and what it brought in over the last minute.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { fmtMoney } from '@/core/ui/logic';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineSummary } from '@/worker/protocol';
import { comesUp } from './balancerModel';
import { DrainLink } from './DrainButton';

function MachineHead({ m }: { m: MachineSummary }) {
  const { word, tone } = machineWord(m);
  return (
    <div class="pt-pc" data-tone={tone}>
      <b>{m.name}</b>
      <span class="pt-word">{word}</span>
      <span class="pt-pay" title="What its programs paid in the last minute of game time">
        {fmtMoney(m.incomePerMinute)}
        <small>/min</small>
      </span>
      {m.offline !== null && !comesUp(m) && (
        <span class="pt-off">
          <Icon name="warn" size={13} /> Offline: {m.offline}
        </span>
      )}
      <DrainLink m={m} />
    </div>
  );
}

export function PortHeads({ machines }: { machines: readonly MachineSummary[] }): JSX.Element {
  return (
    <div class="pt-row pt-heads">
      <span class="pt-type" />
      {machines.map((m) => (
        <MachineHead key={m.id} m={m} />
      ))}
    </div>
  );
}
