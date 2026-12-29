// The places that the button of an advice opens.
import { focusMachine } from '@/app/machinesView';
import { takeInHand } from '@/app/placeHand';
import { inventoryOpen, roomPowerOpen } from '@/core/ui/state';
import { pickAlert } from '@/features/board/ui/alerts/pickAlert';
import { openLaptop } from '@/features/business/ui/laptopState';
import { openPorts } from '@/features/network/ui/portTableState';
import { openApps } from '@/features/os/ui/apps/openApps';
import { openContracts } from '../../contracts/contractsState';
import { buyWhole } from '../../shop/own/waiting';
import type { Go } from './advice';

const PLACES: Record<Exclude<Go, { alert: unknown } | { id: unknown } | { thing: unknown }>['to'], () => void> = {
  parts: () => {
    inventoryOpen.value = true;
  },
  room: () => {
    roomPowerOpen.value = true;
  },
  ports: openPorts,
  contracts: openContracts,
  marketing: () => {
    openLaptop('marketing');
  },
};

export function goThere(go: Go): void {
  if (go.to === 'alert') {
    pickAlert(go.alert);
  } else if (go.to === 'whole') {
    buyWhole(go.id);
  } else if (go.to === 'place') {
    takeInHand(go.thing);
  } else if (go.to === 'machine') {
    focusMachine(go.id);
  } else if (go.to === 'apps') {
    openApps(go.id);
  } else {
    PLACES[go.to]();
  }
}
