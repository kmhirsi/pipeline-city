/* oxlint-disable import/max-dependencies -- the buttons of the guide lead to every window */
// The buttons of the server rack's guide (rackGuide.ts), and its end once a server has clients.

import { connectCable, powerButtonAt } from '@/app/commands';
import { focusMachine } from '@/app/machinesView';
import { takeInHand } from '@/app/placeHand';
import { siteView } from '@/app/siteView';
import { snapshot } from '@/app/store';
import { ackStep, closeShop, openShopAt, roomPowerOpen, tutorial } from '@/core/ui/state';
import { openLaptop } from '@/features/business/ui/laptopState';
import { openPorts } from '@/features/network/ui/portTableState';
import { airToBuy } from '@/features/site/ui/airModel';
import type { MachineSummary } from '@/worker/protocol';
import type { RackAct } from './rackCards';
import * as guides from './rackGuide';
import type { StepView } from './tutorialView';

const DO: Record<RackAct, { label: string; run: (machine: number | null) => void }> = {
  shop: {
    label: 'Show it in the Shop',
    run: () => {
      openShopAt('rack1');
    },
  },
  more: {
    label: 'Show a server in the Shop',
    run: () => {
      openShopAt('server2');
    },
  },
  air: {
    label: 'Show it in the Shop',
    run: () => {
      const s = snapshot.peek(),
        id = s && airToBuy(s);
      if (id !== null) {
        openShopAt(id);
      }
    },
  },
  place: {
    label: 'Place it',
    run: () => {
      const rack = siteView.peek()?.racks.find((r) => r.place === null);
      if (rack) {
        closeShop();
        takeInHand({ rack: rack.id });
      }
    },
  },
  server: {
    label: 'Go to the server',
    run: (machine) => {
      if (machine !== null) {
        closeShop();
        focusMachine(machine);
      }
    },
  },
  plug: {
    label: 'Plug it in',
    run: () => {
      connectCable('lan');
    },
  },
  power: {
    label: 'Press Power',
    run: (machine) => {
      if (machine !== null) {
        powerButtonAt(machine);
      }
    },
  },
  ports: { label: 'Open the port table', run: openPorts },
  servers: {
    label: 'Open the Servers page',
    run: () => {
      openLaptop('servers');
    },
  },
  room: {
    label: 'Open Room power',
    run: () => {
      roomPowerOpen.value = true;
    },
  },
};

export function rackFace(g: guides.RackGuide): Pick<StepView, 'label' | 'problem' | 'action' | 'skip'> {
  const { label, problem, act, once, topic, machine } = g;
  const putAway = (): void => {
    ackStep(topic);
  };
  const run = (): void => {
    if (act !== null) {
      DO[act].run(machine);
    }
    if (once) {
      putAway();
    }
  };
  return { label, problem, action: act === null ? null : { label: DO[act].label, run }, skip: putAway };
}

/** Once a server has clients the player knows how to build one: a server that stops later does not bring the lesson back. */
export function endRackBuild(machines: readonly MachineSummary[]): void {
  if (guides.serverServes(machines) && !tutorial.peek().acks.includes('rackBuild')) {
    ackStep('rackBuild');
  }
}
