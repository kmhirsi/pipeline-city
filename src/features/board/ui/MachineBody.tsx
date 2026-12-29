// The Machine drawer's insides: what each tab shows, and how Escape closes the drawer.
import { useEffect } from 'preact/hooks';
import { selected } from '@/app/hover';
import { dragging } from '@/app/interaction';
import type { PanelTab } from '@/core/ui/kit/Panel';
import { openMachine } from '@/core/ui/state';
import { TracePanel } from '@/features/cpu/ui/TracePanel';
import { NetPanel } from '@/features/network/ui/NetPanel';
import { Overview } from './overview/Overview';
import { PartsPage } from './parts/PartsPage';
import { PowerPage } from './power/PowerPage';

type MachineTab = NonNullable<Parameters<typeof openMachine>[0]>;
type Snap = Parameters<typeof PowerPage>[0]['s'];

const OVERVIEW: PanelTab<MachineTab> = {
  id: 'overview',
  label: 'Overview',
  icon: 'gauge',
  title: 'What the machine does, and what slows it down',
};
const PARTS: PanelTab<MachineTab> = {
  id: 'parts',
  label: 'Parts',
  icon: 'slot',
  title: 'Each part of the machine, and what fits in its place',
};
const POWER: PanelTab<MachineTab> = {
  id: 'power',
  label: 'Power',
  icon: 'bolt',
  title: 'The circuits of the room, the bill and the power supply',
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

/** The level that opens the Trace: before it, its lines name things that the game has not shown yet. */
const TRACE_LEVEL = 8;
export const traceReady = (s: Pick<Snap, 'level' | 'sandbox'>): boolean => s.sandbox || s.level.level >= TRACE_LEVEL;

/** The drawer's tabs: the Network one only while there is a network card. */
export function machineTabs(hasNet: boolean, hasTrace: boolean): PanelTab<MachineTab>[] {
  return [OVERVIEW, PARTS, POWER, ...(hasNet ? [NETWORK] : []), ...(hasTrace ? [TRACE] : [])];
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
  if (tab === 'parts') {
    return <PartsPage s={s} />;
  }
  if (tab === 'power') {
    return <PowerPage s={s} />;
  }
  if (tab === 'network') {
    return <NetPanel />;
  }
  return tab === 'trace' ? <TracePanel /> : <Overview />;
}
