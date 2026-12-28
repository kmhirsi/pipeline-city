// The router's port table: six types of client, each sent to one machine by hand. It opens from the router's card, the PC's tag and the Machine drawer,
// once there is a router and a second machine (`portTableReady`). With the load balancer a type can go to several machines.
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { machinesView, several } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PanelHead } from '@/core/ui/kit/Panel';
import { BalancerStrip } from './BalancerStrip';
import { PortRows } from './PortRows';
import { closePorts, portsOpen } from './portTableState';
import { isWide } from './portWide';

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
  const { machines } = machinesView.value,
    shared = (s.rackNet?.balancer?.machine ?? null) !== null;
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
        aria-label="Port table"
        style={{ '--pcs': machines.length }}
      >
        <PanelHead
          icon="router"
          title="Port table"
          sub={`${router.name}: which machine gets which clients`}
          closeLabel="Close port table"
          onClose={closePorts}
        />
        <div class="k-win-body pt-body">
          {s.rackNet?.balancer && <BalancerStrip b={s.rackNet.balancer} s={s} machines={machines} />}
          <PortRows s={s} machines={machines} shared={shared} />
        </div>
        <footer class="k-foot pt-foot">
          {shared
            ? 'The router reads the port of a client and nothing else. The load balancer sees who is busy, and leaves out a machine that does not answer.'
            : 'The router reads the port of a client and nothing else. It does not see that a machine is busy or off.'}
        </footer>
      </div>
    </div>
  );
}
