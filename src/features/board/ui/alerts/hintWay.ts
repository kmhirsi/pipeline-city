// Where the button of a hint's toast goes: to the fix, as a press on the alert that says the same. Loaded with the Status overlay (`StatusHud.tsx`).
import { networkLens } from '@/app/hover';
import { snapshot } from '@/app/store';
import { logOpen } from '@/core/ui/panels/logState';
import { hintRoute } from '@/core/ui/state';
import { openPorts } from '@/features/network/ui/portTableState';
import { SHARING_HINT } from '@/features/network/ui/sharingToast';
import type { Snapshot } from '@/worker/game/game';
import { machineAlerts } from '../../sim/alerts/alerts';
import { pickAlert } from './pickAlert';
import { shopFor } from './shopWay';

/** The alert that says the same as a hint (`logicHints.ts`). */
const ALERTS: Record<string, readonly string[]> = {
  throttle: ['hot-throttle'],
  overheat: ['hot-errors', 'hot-burn'],
  burnt: ['burnt'],
  trip: ['psu-tripped'],
  brownout: ['psu-brownout'],
  looseFan: ['fan-out'],
  keyIgnored: ['key-ignored'],
  osFull: ['os-full'],
  spoolFull: ['spool-full'],
  linkDown: ['link-down'],
};

/** The hints that no alert says. */
const PLACES: Record<string, (s: Snapshot) => void> = {
  stall: (s) => {
    shopFor('cpu', s.devices.find((d) => d.kind === 'cpu')?.id ?? 'cpu0')(s);
  },
  queue: () => {
    logOpen.value = true;
  },
  saturated: () => {
    networkLens.value = true;
  },
  [SHARING_HINT.id]: openPorts,
};

/** What the button does; null for a hint that asks for nothing, and once its trouble is gone. */
export function hintWay(id: string): (() => void) | null {
  const s = snapshot.value,
    place = PLACES[id],
    same = ALERTS[id];
  if (s === null) {
    return null;
  }
  if (place) {
    return () => {
      place(s);
    };
  }
  const alert = same && machineAlerts(s).find((a) => same.includes(a.id));
  return alert
    ? () => {
        pickAlert(alert);
      }
    : null;
}

hintRoute.value = hintWay;
