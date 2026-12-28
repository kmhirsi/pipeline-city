// The words of the server rack's guide, one card for each thing (rackGuide.ts says when each one shows). Data only.

import type { RackStepId } from './tutorialTypes';

/** What the button of a card does (rackFace.ts). */
export type RackAct = 'shop' | 'more' | 'air' | 'place' | 'server' | 'plug' | 'ports' | 'servers' | 'room' | 'power';

export interface RackCard {
  /** The answer in `TutorialState.acks` that puts it away. The cards of the first server share one. */
  topic:
    | 'rackBuy'
    | 'rackBuild'
    | 'rackLan'
    | 'rackTrip'
    | 'rackWarm'
    | 'rackSwap'
    | 'rackSwitch'
    | 'rackShare'
    | 'rackCircuits'
    | 'rackAir'
    | 'rackFill';
  title: string;
  text: string;
  act?: RackAct;
  /** Its button puts it away too: there is nothing more to say. */
  once?: true;
  /** Its place among the steps of the first server. */
  n?: number;
}

export const RACK_CARDS: Record<RackStepId, RackCard> = {
  rackBuy: {
    topic: 'rackBuy',
    title: 'A rack for servers',
    text: 'A PC takes a whole place of the room. A rack holds many machines in one place, one over the other, and each one works for your clients.',
    act: 'shop',
    once: true,
  },
  rackPlace: {
    topic: 'rackBuild',
    title: 'Put the rack in the room',
    text: 'Your rack waits in Parts, with all that is in it. Choose a place for it: the free ones light up. You can move it later.',
    act: 'place',
  },
  rackGo: {
    topic: 'rackBuild',
    title: 'Your first server',
    text: 'It is in the rack, and it is empty. Its parts wait on the shelf. Go to it and build it, as you built your PC.',
    act: 'server',
  },
  rackOpen: {
    topic: 'rackBuild',
    title: 'Open the server',
    text: 'Take a part from the shelf. The server slides out on its rails and its lid comes off. Then drop the part in its place.',
    n: 1,
  },
  rackFans: {
    topic: 'rackBuild',
    title: 'A wall of fans',
    text: 'The heatsink has no fan of its own. Five fans in a row blow through the whole server. When one dies, the others turn faster.',
    n: 2,
  },
  rackRear: {
    topic: 'rackBuild',
    title: 'Two power supplies',
    text: 'They go in at the rear: a half rack rolls out for it. One is enough to run. With two, one can die and the server stays on.',
    n: 3,
  },
  rackDrive: {
    topic: 'rackBuild',
    title: 'The drives',
    text: 'They go in at the front, sixteen at the most. Put one in, then its OS.',
    n: 4,
  },
  rackLan: {
    topic: 'rackLan',
    title: 'Connect it',
    text: 'The network cable of a server goes to the switch in its rack. The switch joins all the servers to your router.',
    act: 'plug',
    n: 5,
  },
  rackOn: {
    topic: 'rackBuild',
    title: 'Switch it on',
    text: 'The button below starts it. The laptop can do it too: its Servers page shows each server, its heat and its parts.',
    act: 'power',
    n: 6,
  },
  rackWait: {
    topic: 'rackBuild',
    title: 'It starts',
    text: 'The OS loads, then the server joins the network. The line below says what it waits for.',
    n: 6,
  },
  rackClients: {
    topic: 'rackBuild',
    title: 'Send it clients',
    text: 'You split the clients by hand, and it gets none yet. In Traffic, choose Share everything, or press Use it for the suggested split.',
    act: 'ports',
    n: 7,
  },
  rackTrip: {
    topic: 'rackTrip',
    title: 'A breaker is off',
    text: 'A breaker goes off when its circuit carries too much. All that was on it is dark. First take load away, then switch it on again.',
    act: 'room',
  },
  rackWarm: {
    topic: 'rackWarm',
    title: 'Too much on one circuit',
    text: 'All that is on a circuit shares one wire, and this one gets warm. With more load its breaker goes off. Switch a machine off, or move a cord.',
    act: 'room',
    once: true,
  },
  rackSwap: {
    topic: 'rackSwap',
    title: 'Hot swap',
    text: 'You can change a drive, a fan or a power supply while the server runs. Pull the old one, push in the new one.',
    act: 'server',
    once: true,
  },
  rackSwitch: {
    topic: 'rackSwitch',
    title: 'One cable for all',
    text: 'One cable, the uplink, joins the switch to your router. All your servers share it. When it is full, clients wait. The Servers page shows how full it is.',
    act: 'servers',
    once: true,
  },
  rackShare: {
    topic: 'rackShare',
    title: 'Share the clients',
    text: 'You split the clients by hand: one machine for each type. In Traffic, Share everything gives them to all machines. A load balancer does it for the types you choose.',
    act: 'ports',
    once: true,
  },
  rackCircuits: {
    topic: 'rackCircuits',
    title: 'Two cords, two circuits',
    text: 'Each server has two power cords, one for each circuit. When one breaker goes off, the other circuit carries it all. So leave room on both.',
    act: 'servers',
    once: true,
  },
  rackAir: {
    topic: 'rackAir',
    title: 'The room gets hot',
    text: 'All the power that your machines take becomes heat in this room. The building takes out a part of it. In hot air every part runs hotter, and a hot part slows down. An air conditioner moves the heat out to the street.',
    act: 'room',
    once: true,
  },
  rackFill: {
    topic: 'rackFill',
    title: 'Get the most out of this room',
    text: 'This is the last goal: a room that does great work for some minutes. Add servers, and give them better processors and cards. Then send them more clients: only the jobs that you finish count.',
    act: 'more',
    once: true,
  },
};
