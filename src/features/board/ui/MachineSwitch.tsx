// One button per machine, for the head of the Machine drawer: the way to another machine where its plate is not on the screen (the board view, a phone).
import type { JSX } from 'preact';
import { focusMachine, machinesView, several } from '@/app/machinesView';
import { machineWord } from '@/core/ui/logicMachine';

/** Nothing with one machine. */
export function MachineSwitch(): JSX.Element | null {
  const { inView, machines } = machinesView.value;
  return several.value ? (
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
  ) : null;
}
