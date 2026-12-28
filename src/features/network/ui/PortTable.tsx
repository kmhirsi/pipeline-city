// The Traffic window: who gets the clients. The router shares them all (ShareRows.tsx), or the player sends each of the six types to a machine by hand: the router's
// port table (PortRows.tsx). It opens from the router's card, the PC's tag and the Machine drawer, once there is a router and a second machine (`portTableReady`).
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { machinesView, several } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PanelHead } from '@/core/ui/kit/Panel';
import { closePorts, portsOpen } from './portTableState';
import { isWide } from './portWide';
import { TrafficBody } from './TrafficBody';
import { TrafficFoot } from './TrafficFoot';

const onEscape = (e: KeyboardEvent): void => {
  if (e.key === 'Escape') {
    closePorts();
  }
};

function listenEscape(): () => void {
  globalThis.addEventListener('keydown', onEscape);
  return () => {
    globalThis.removeEventListener('keydown', onEscape);
  };
}

export function PortTable(): JSX.Element | null {
  const s = snapshot.value,
    router = s?.net.router ?? null,
    open = portsOpen.value && several.value && router !== null;
  useEffect(() => (open ? listenEscape() : undefined), [open]);
  if (!open || !s) {
    return null;
  }
  const { machines } = machinesView.value;
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a click on the backdrop closes; Esc is the keyboard way
    <div
      class="modal-back k-win-back"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          closePorts();
        }
      }}
    >
      <div
        tabIndex={-1}
        class={`card ports k-win k-plate lit ${isWide(machines) ? 'wide' : ''}`}
        data-cue="ui_panel_open"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dialog element brings its own box and open state
        role="dialog"
        aria-modal="true"
        aria-label="Traffic"
        style={{ '--pcs': machines.length }}
      >
        <PanelHead
          icon="router"
          title="Traffic"
          sub={`${router.name}: which machine gets which clients`}
          closeLabel="Close traffic"
          onClose={closePorts}
        />
        <TrafficBody s={s} machines={machines} />
        <TrafficFoot s={s} machines={machines} />
      </div>
    </div>
  );
}
