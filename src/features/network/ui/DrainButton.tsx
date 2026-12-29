// The button that keeps new clients away from a machine, or lets them in again: in the Traffic window and in the foot of the Machine drawer.

import type { JSX } from 'preact';
import { setDrain } from '@/app/commands';
import { inView, machinesView } from '@/app/machinesView';
import { Icon } from '@/core/ui/kit/Icons';
import type { MachineSummary } from '@/worker/protocol';
import { drainSay } from './drainModel';

const press = (m: MachineSummary) => (): void => {
  setDrain(m.id, m.drain === undefined);
};

/** As a link beside the name of the machine. Nothing for one that no client can reach. */
export function DrainLink({ m }: { m: MachineSummary }): JSX.Element | null {
  const { button, title } = drainSay(m, machinesView.value.machines);
  return m.offline === null || m.drain ? (
    <button
      type="button"
      class="k-link pt-drain"
      data-cue="ui_click"
      aria-label={`${m.name}: ${button}`}
      title={title}
      onClick={press(m)}
    >
      {button}
    </button>
  ) : null;
}

/** For the machine in view. */
export function DrainFootButton(): JSX.Element | null {
  const { machines } = machinesView.value,
    m = machines.find((x) => x.id === inView.value);
  if (!m) {
    return null;
  }
  const { button, title } = drainSay(m, machines);
  return (
    <button type="button" class="k-btn" data-cue="ui_click" title={title} onClick={press(m)}>
      <Icon name="eject" size={15} />
      {button}
    </button>
  );
}
