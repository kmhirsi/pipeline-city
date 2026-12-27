// The ways to the port table: on the tag over the PC and in the foot of the Machine drawer. Nothing shows while there is no table.
import type { JSX } from 'preact';
import { Icon } from '@/core/ui/kit/Icons';
import { hasPortTable, openPorts } from './portTableState';

export function PortsTagButton(): JSX.Element | null {
  return hasPortTable() ? (
    <button
      type="button"
      class="st-ports"
      data-cue="ui_click"
      aria-label="Port table"
      title="Port table: which PC gets which clients"
      onClick={openPorts}
    >
      <Icon name="router" size={22} />
    </button>
  ) : null;
}

/** `before` runs first: on a phone the drawer would lie over the table. */
export function PortsFootButton({ before }: { before: () => void }): JSX.Element | null {
  return hasPortTable() ? (
    <button
      type="button"
      class="k-btn"
      data-cue="ui_click"
      title="Which PC gets which clients"
      onClick={() => {
        before();
        openPorts();
      }}
    >
      <Icon name="router" size={15} />
      Port table
    </button>
  ) : null;
}
