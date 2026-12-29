// The foot of the Machine drawer: the windows that go with the machine, its OS, with several machines the port table, one more machine like it, and its way to another place.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { openMachine, toggleOs } from '@/core/ui/state';
import { CopyFootButton } from '@/features/economy/ui/copy/CopyFootButton';
import { canCopy } from '@/features/economy/ui/copy/copyView';
import { SellFootButton } from '@/features/economy/ui/whole/SellFootButton';
import { DrainFootButton } from '@/features/network/ui/DrainButton';
import { PortsFootButton } from '@/features/network/ui/PortsButton';
import { hasPortTable } from '@/features/network/ui/portTableState';
import { MoveFootButton } from '@/features/room/ui/place/MoveFootButton';

const shut = (): void => {
  openMachine(null);
};

export function MachineFoot({ os }: { os: boolean }): JSX.Element | null {
  return os || hasPortTable() || canCopy.value ? (
    <footer class="k-foot">
      <CopyFootButton before={shut} />
      <SellFootButton before={shut} />
      {os && (
        <button
          type="button"
          class="k-btn"
          data-cue="ui_click"
          data-hud="os"
          title="The operating system: programs, memory and drives"
          onClick={toggleOs}
        >
          <Icon name="screen" size={15} />
          OS
        </button>
      )}
      {os && <DrainFootButton />}
      <PortsFootButton before={shut} />
      <MoveFootButton before={shut} />
    </footer>
  ) : null;
}
