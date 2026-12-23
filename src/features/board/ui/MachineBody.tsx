// The Machine drawer's insides: what each tab shows, and how Escape closes the drawer.
import { useEffect } from 'preact/hooks';
import { selected } from '@/app/hover';
import { dragging } from '@/app/interaction';
import type { PanelTab } from '@/core/ui/kit/Panel';
import { PowerLoad, Stats } from '@/core/ui/panels/Stats';
import { VrmFold } from '@/core/ui/panels/StatsVrm';
import { openMachine } from '@/core/ui/state';
import { TracePanel } from '@/features/cpu/ui/TracePanel';
import { BillDetails } from '@/features/economy/ui/progress/PowerBill';
import { NetPanel } from '@/features/network/ui/NetPanel';

type MachineTab = NonNullable<Parameters<typeof openMachine>[0]>;
type Snap = Parameters<typeof BillDetails>[0]['s'];

const OVERVIEW: PanelTab<MachineTab> = {
  id: 'overview',
  label: 'Overview',
  icon: 'gauge',
  title: 'Speed, stalls, clients and parts',
};
const POWER: PanelTab<MachineTab> = {
  id: 'power',
  label: 'Power',
  icon: 'bolt',
  title: 'The power supply and the bill',
};
const NETWORK: PanelTab<MachineTab> = {
  id: 'network',
  label: 'Network',
  icon: 'net',
  title: 'The link, transfers and offers',
};
const TRACE: PanelTab<MachineTab> = {
  id: 'trace',
  label: 'Trace',
  icon: 'wave',
  title: 'What the processor does, cycle by cycle',
};

/** The drawer's tabs: the Network one only while there is a network card. */
export function machineTabs(hasNet: boolean): PanelTab<MachineTab>[] {
  return hasNet ? [OVERVIEW, POWER, NETWORK, TRACE] : [OVERVIEW, POWER, TRACE];
}

/** A screen that takes Escape before the drawer does: a dialog, the menu, Settings. */
const OVER = '[role="dialog"], [role="alertdialog"], .pl-menu.paused, .pl-menu.settings';

/** Escape closes the drawer, after what is over it (a dialog, a picked part's card, a drag). */
export function useEscapeCloses(open: boolean): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector(OVER) !== null) {
        return;
      }
      if ((selected.peek() ?? '') !== '' || dragging.peek()) {
        return;
      }
      openMachine(null);
    };
    if (open) {
      globalThis.addEventListener('keydown', onKey);
    }
    return () => {
      globalThis.removeEventListener('keydown', onKey);
    };
  }, [open]);
}

/** The page of one tab. */
export function body(tab: MachineTab, s: Snap): ReturnType<typeof NetPanel> {
  if (tab === 'power') {
    return (
      <div class="stats">
        <BillDetails s={s} />
        <PowerLoad power={s.power} />
        <VrmFold s={s} />
      </div>
    );
  }
  if (tab === 'network') {
    return <NetPanel />;
  }
  return tab === 'trace' ? <TracePanel /> : <Stats />;
}
