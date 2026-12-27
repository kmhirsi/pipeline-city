// The foot of the Machine drawer: the windows that go with the machine, its OS and, with several machines, the port table.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { openMachine, toggleOs } from '@/core/ui/state';
import { PortsFootButton } from '@/features/network/ui/PortsButton';
import { hasPortTable } from '@/features/network/ui/portTableState';

export function MachineFoot({ os }: { os: boolean }): JSX.Element | null {
  return os || hasPortTable() ? (
    <footer class="k-foot">
      {os && (
        <button
          type="button"
          class="k-btn"
          data-cue="ui_click"
          data-cue-next="ui_transition_in"
          data-hud="os"
          title="The operating system: programs, memory and drives"
          onClick={toggleOs}
        >
          <Icon name="screen" size={15} />
          OS window
        </button>
      )}
      <PortsFootButton
        before={() => {
          openMachine(null);
        }}
      />
    </footer>
  ) : null;
}
