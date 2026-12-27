// The way to another machine in the head of the Machine drawer, where its plate is not on the screen (the board view, a phone): one button per machine, or a list
// once there are more than fit.
import type { JSX } from 'preact';
import { focusMachine, machinesView, several } from '@/app/machinesView';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineSummary } from '@/worker/protocol';

/** The head has room for this many names. */
const BUTTONS = 2;

function Pick({ machines, inView }: { machines: readonly MachineSummary[]; inView: number }): JSX.Element {
  return (
    <select
      class="machine-pick"
      data-cue="ui_tab_switch"
      aria-label="Machine in view"
      title="M: next machine"
      value={inView}
      onChange={(e) => {
        focusMachine(Number(e.currentTarget.value));
      }}
    >
      {machines.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}

/** Nothing with one machine. */
export function MachineSwitch(): JSX.Element | null {
  const { inView, machines } = machinesView.value;
  if (!several.value) {
    return null;
  }
  return machines.length > BUTTONS ? (
    <Pick machines={machines} inView={inView} />
  ) : (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a fieldset brings its own box styles
    <div class="k-seg machine-switch" role="group" aria-label="Machine in view">
      {machines.map((m) => (
        <button
          type="button"
          key={m.id}
          class={m.id === inView ? 'on' : ''}
          data-cue="ui_tab_switch"
          aria-pressed={m.id === inView}
          title={`${m.name}: ${machineWord(m).word} (M: next machine)`}
          onClick={() => {
            focusMachine(m.id);
          }}
        >
          {m.name}
        </button>
      ))}
    </div>
  );
}
