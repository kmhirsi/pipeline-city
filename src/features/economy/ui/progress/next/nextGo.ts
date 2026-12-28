// Where a press on the next step leads.
import { takeInHand } from '@/app/placeHand';
import { logOpen } from '@/core/ui/panels/logState';
import { inventoryOpen, openMilestones, openShopAt, roomPowerOpen } from '@/core/ui/state';
import { pickAlert } from '@/features/board/ui/alerts/pickAlert';
import { openLaptop } from '@/features/business/ui/laptopState';
import { goTo } from '@/features/jobs/ui/window/goTo';
import { openPorts } from '@/features/network/ui/portTableState';
import type { Go } from './nextStep';

const PLACES: Record<Extract<Go, { to: 'parts' | 'room' | 'ports' | 'marketing' }>['to'], () => void> = {
  parts: () => {
    inventoryOpen.value = true;
  },
  room: () => {
    roomPowerOpen.value = true;
  },
  ports: openPorts,
  marketing: () => {
    openLaptop('marketing');
  },
};

export function goNext(go: Go): void {
  if (go.to === 'alert') {
    pickAlert(go.alert);
  } else if (go.to === 'shop') {
    openShopAt(go.part);
  } else if (go.to === 'place') {
    takeInHand(go.thing);
  } else if (go.to === 'level') {
    openMilestones(go.level);
  } else if (go.to === 'cause') {
    // (the page of the last jobs is in the Jobs window)
    logOpen.value = go.cause.goal.to === 'past';
    goTo(go.cause);
  } else {
    PLACES[go.to]();
  }
}
