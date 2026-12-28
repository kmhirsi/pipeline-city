// The tutorial's first two chapters: build the machine, then the first jobs (see tutorial.ts).

import type { StepDef } from './tutorialTypes';
import {
  CABLES,
  cableDone,
  cheapestCpu,
  coolerFanSpots,
  cpuFanFitted,
  fitsGeneralStep,
  invOf,
  looseCaseFans,
} from './tutorialQueries';
import {
  INVENTORY_ID,
  installTargets,
  plugTarget,
  swapTargets,
  whenAffordable,
  whileSwapQueued,
} from './tutorialTargets';

export const WORKSHOP_STEPS: StepDef[] = [
  {
    id: 'welcome',
    chapter: null,
    title: 'Welcome',
    flag: null,
    text: 'Welcome to Pipeline City! This tiny workshop is yours now. Clients will bring you jobs on little USB sticks called keys. Your machine does each job and you get paid. First things first: you need a machine! Open Parts (key 1, at the bottom) and drag the parts onto the board.',
    targets: () => [INVENTORY_ID],
  },
  {
    id: 'cpu',
    chapter: 'Build',
    title: 'Install the processor',
    flag: 'cpuInstalled',
    text: 'Every computer has a brain. This one is called the processor, or CPU, and it does all the thinking, one tiny step at a time.',
    todo: 'Drag the processor from Parts onto the big square socket.',
    targets: installTargets('cpu'),
  },
  {
    id: 'cooler',
    chapter: 'Build',
    title: 'Install the heatsink',
    flag: 'coolerInstalled',
    text: 'Thinking is hot work! The CPU gets toasty while it runs, so it needs a heatsink: a block of metal fins that soaks up the heat.',
    todo: 'Drag the heatsink onto the processor.',
    targets: (s) => {
      const items = invOf(s, 'cooler');
      return [INVENTORY_ID, ...items.map((i) => `inv:${i.id}`), ...items.flatMap((i) => i.freeSlots)];
    },
  },
  {
    id: 'fan',
    chapter: 'Build',
    title: 'Clip on the fan',
    flag: null,
    done: (s, p) => p.poweredOn || cpuFanFitted(s),
    text: 'Fins alone cool slowly. A fan blows air through them and carries the heat away much faster.',
    todo: 'Drag the fan onto the heatsink.',
    targets: (s) => {
      const items = invOf(s, 'fan'),
        spots = coolerFanSpots(s);
      return [
        INVENTORY_ID,
        ...items.map((i) => `inv:${i.id}`),
        ...items.flatMap((i) => i.freeSlots.filter((x) => spots.includes(x))),
      ];
    },
  },
  {
    id: 'ram',
    chapter: 'Build',
    title: 'Install the memory',
    flag: 'ramInstalled',
    text: 'Now a desk to work on. Memory (RAM) is where the machine keeps a job while it works on it. Small or slow memory makes the brain sit around waiting.',
    todo: 'Drag the memory stick into a long slot next to the processor.',
    targets: installTargets('ram'),
  },
  {
    id: 'psu',
    chapter: 'Build',
    title: 'Install the power supply',
    flag: 'psuInstalled',
    text: 'Time for some energy! The power supply takes electricity from the wall socket and turns it into the low voltages that every other part needs. Its own cables plug themselves in.',
    todo: 'Drag the power supply into the bay below the board.',
    targets: installTargets('psu'),
  },
  {
    id: 'cables',
    chapter: 'Build',
    title: 'Plug in the fan and the screen',
    flag: null,
    done: (s, p) => CABLES.every((c) => cableDone(s, p, c)),
    text: "Two cables are yours to plug in. The fan cable lets the board spin the heatsink's fan: without it the CPU runs hot. The video cable carries pictures to the monitor on your desk, so you can see what the machine is up to.",
    todo: 'Drag the lit plug to its socket. The socket lights up as you drag.',
    // One cable at a time, and only its two ends (plug and socket), not the whole device around it. The supply's cables
    // come first: they are loose only when the player pulled one out, or in an old save.
    targets: (s) => {
      const c = CABLES.find((x) => s.cables.find((y) => y.id === x.id)?.connected !== true);
      if (!c) {
        return [];
      }
      return c.id === 'pcmains' ? ['cable.pcmains', 'socket'] : [`cable.${c.id}`];
    },
  },
  {
    id: 'caseFans',
    chapter: 'Build',
    title: 'Plug in the case fans',
    flag: null,
    // (a game that is past its first key is not sent back for a fan that is loose later: the alerts name it)
    done: (s, p) => p.firstKeyPlugged || looseCaseFans(s).length === 0,
    text: 'The case has fans of its own. They pull cool air in, so that all the parts stay cool. Each fan plugs into the fan hub, a small box that feeds them all, and the hub plugs into the board.',
    todo: 'Drag each lit plug to its socket. The socket lights up as you drag.',
    // One cable at a time, as in the cables step.
    targets: (s) =>
      looseCaseFans(s)
        .slice(0, 1)
        .map((id) => `cable.${id}`),
  },
  {
    id: 'plugKey',
    chapter: 'First jobs',
    title: 'Plug in a client key',
    flag: 'firstKeyPlugged',
    text: 'Your first client has arrived! Jobs come on USB keys, a bit like a letter in an envelope. Plugging one in wakes the machine up: it checks itself, then reads the job off the key.',
    todo: 'Click a key on the desk, or drag it into the USB port.',
    targets: (s, drag) => plugTarget(s, drag),
  },
  {
    id: 'watch',
    chapter: 'First jobs',
    title: 'Watch it work',
    flag: 'firstKeyEjected',
    text: 'The machine does the job and writes the answer back onto the key. When the job is done the key pops out, you get paid and the machine goes back to sleep.',
    todo: 'Nothing to do: watch the monitor until the key pops out.',
    targets: () => ['monitor'],
  },
  // ---- the three numbers at the top: explained once, with the game held, right after the first pay ----
  {
    id: 'money',
    chapter: 'First jobs',
    title: 'Your first pay',
    flag: null,
    ack: true,
    text: 'You just got paid! Look at the top left: that number is your money. Every delivered key adds to it. Money buys better parts, and better parts earn even more money.',
    targets: () => ['hud:money'],
  },
  {
    id: 'reputation',
    chapter: 'First jobs',
    title: 'Your reputation',
    flag: null,
    ack: true,
    text: 'The star next to it is your reputation. Clients love quick answers: serve them fast and it climbs, keep them waiting and it drops. A good reputation brings more clients, and better paid jobs. Your first clients are friends: up to level 5 they wait gladly, so take your time.',
    targets: () => ['hud:reputation'],
  },
  {
    id: 'level',
    chapter: 'First jobs',
    title: 'Your level',
    flag: null,
    ack: true,
    text: 'At the top centre is your level. Each delivered job adds to your client base, and when the bar fills you level up: new parts and new kinds of jobs unlock. Click it any time to peek at what is coming.',
    targets: () => ['hud:level'],
  },
  {
    id: 'cycle',
    chapter: 'First jobs',
    title: 'Next job: plug the next key',
    flag: 'firstManualCycle',
    text: 'For now the machine only looks at the USB port when it wakes up, so every job needs a fresh start. A new key starts it by itself.',
    todo: 'Click the next key, or drag it into the USB port.',
    targets: (s, drag) => (!s.plugged && s.tray[0] ? plugTarget(s, drag) : []),
  },
  {
    id: 'spend',
    chapter: 'First jobs',
    title: 'Spend your first money',
    flag: 'firstPurchase',
    text: 'You have money to spend! Better parts finish jobs sooner, and sooner means more money. A new part lands in Parts.',
    todo: 'Open the Shop and buy the lit processor.',
    // The Shop, not the processor on the board: the cooler sits on top of it and takes the click.
    targets: whenAffordable(cheapestCpu, (s) => {
      const buy = cheapestCpu(s);
      return ['hud:shop', ...(buy === null ? [] : [`buy:${buy}`])];
    }),
  },
  // ---- storage and the OS ----
  {
    id: 'fit',
    chapter: 'First jobs',
    title: 'Fit your new part',
    flag: null,
    done: (s) => !s.inventory.some((i) => fitsGeneralStep(s, i)),
    text: 'Your new part is waiting in Parts. The machine swaps it in for you. If a job is running, it finishes that job first.',
    todo: 'Drag the new part onto the old one.',
    targets: whileSwapQueued((s) => swapTargets(s.inventory.filter((i) => fitsGeneralStep(s, i)))),
  },
];
