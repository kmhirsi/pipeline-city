import type { JSX } from 'preact';
import { focusMachine, machinesView } from '@/app/machinesView';
import { ShelfGroup } from './ShelfGroup';

/** The other machines: a press shows the parts of that one. */
export function OtherMachines(): JSX.Element | null {
  const { machines, inView } = machinesView.value,
    others = machines.filter((m) => m.id !== inView);
  return others.length === 0 ? null : (
    <ShelfGroup icon="pc" name="Other machines">
      <div class="own-others">
        {others.map((m) => (
          <button
            type="button"
            key={m.id}
            class="k-btn sm"
            data-cue="ui_click"
            title={`Show the parts of ${m.name}`}
            onClick={() => {
              focusMachine(m.id);
            }}
          >
            {m.name}
          </button>
        ))}
      </div>
    </ShelfGroup>
  );
}
