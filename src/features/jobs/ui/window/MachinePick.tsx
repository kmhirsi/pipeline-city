// With several machines: the jobs of all of them, or of one. The contracts are always all.
import type { JSX } from 'preact';
import { machinesView } from '@/app/machinesView';
import { logMachine, logTab } from '@/core/ui/panels/logState';
import { onlyMachine } from './scope';

export function MachinePick(): JSX.Element | null {
  const { machines } = machinesView.value;
  return machines.length < 2 || logTab.value === 'deals' ? null : (
    <select
      class="jw-pick"
      aria-label="Machine"
      value={onlyMachine() ?? ''}
      onChange={(e) => {
        const { value } = e.currentTarget;
        logMachine.value = value === '' ? null : Number(value);
      }}
    >
      <option value="">All machines</option>
      {machines.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}
