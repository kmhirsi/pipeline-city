// The Machine drawer (right edge): how the computer does, on four tabs. The dock's Machine button, the Stats tab's read-outs and the
// lens rows open it; the open flags of `panelState` say which tab shows.
import type { JSX } from 'preact';
import { nameInView, several } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PanelHead, PanelTabs } from '@/core/ui/kit/Panel';
import { statusChip } from '@/core/ui/logic';
import { machineTab, openMachine } from '@/core/ui/state';
import * as netui from '@/features/network/ui/netui';
import { body, machineTabs, traceReady, useEscapeCloses } from './MachineBody';
import { MachineFoot } from './MachineFoot';
import { MachineSwitch } from './MachineSwitch';

export function MachineDrawer(): JSX.Element | null {
  const s = snapshot.value;
  const open = machineTab.value;
  useEscapeCloses(open !== null && s !== null);
  if (!s || open === null) {
    return null;
  }
  const hasNet = netui.netPanel(s) !== null;
  // (a tab whose page is gone falls back to the overview: the network can go away with its card)
  const hasTrace = traceReady(s),
    gone = (open === 'network' && !hasNet) || (open === 'trace' && !hasTrace),
    tab = gone ? 'overview' : open;
  const tabs = machineTabs(hasNet, hasTrace);
  const state = statusChip(s);
  return (
    <aside
      tabIndex={-1}
      class="k-drawer k-plate lit machine"
      data-cue="ui_panel_open"
      data-tab={tab}
      aria-label="Machine"
    >
      <PanelHead
        icon="gauge"
        title={several.value ? nameInView.value : 'Machine'}
        sub={
          <>
            <i class={`k-led ${state.level}`} aria-hidden="true" /> {state.text}
          </>
        }
        closeLabel="Close the machine panel"
        onClose={() => {
          openMachine(null);
        }}
      >
        <MachineSwitch />
      </PanelHead>
      <PanelTabs label="Machine" tabs={tabs} value={tab} onPick={openMachine} />
      <div class="k-drawer-body">{body(tab, s)}</div>
      <MachineFoot os={s.os !== null} />
    </aside>
  );
}
