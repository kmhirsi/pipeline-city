// The Machine drawer (right edge): how the computer does, on four tabs. The dock's Machine button, the Stats tab's read-outs and the
// lens rows open it; the open flags of `panelState` say which tab shows.
import type { JSX } from 'preact';
import { nameInView, several } from '@/app/machinesView';
import { snapshot } from '@/app/store';
import { PanelHead, PanelTabs } from '@/core/ui/kit/Panel';
import { Icon } from '@/core/ui/kit/Icons';
import { statusChip } from '@/core/ui/logic';
import { machineTab, openMachine, toggleOs } from '@/core/ui/state';
import * as netui from '@/features/network/ui/netui';
import { body, machineTabs, useEscapeCloses } from './MachineBody';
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
  const tab = open === 'network' && !hasNet ? 'overview' : open;
  const tabs = machineTabs(hasNet);
  const state = statusChip(s);
  return (
    <aside class="k-drawer k-plate lit machine" data-cue="ui_panel_open" data-tab={tab} aria-label="Machine">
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
      {s.os && (
        <footer class="k-foot">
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
        </footer>
      )}
    </aside>
  );
}
