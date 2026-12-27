// What the second PC still needs before clients can reach it, in the order to do it (secondPc.ts shows the first open one). It is judged from the parts it
// has now, so it does not matter what the player did first. Pure.

import type { Snapshot } from '@/worker/game/game';
import { getSpec } from '../../board/sim/specs';
import * as ask from './tutorialQueries';
import { INVENTORY_ID, installTargets, swapTargets } from './tutorialTargets';

export interface PcTask {
  card: 'pc2build' | 'pc2connect';
  done: (s: Snapshot) => boolean;
  /** The line under the text: what to do now. */
  goal: (s: Snapshot) => string;
  targets: (s: Snapshot) => string[];
  /** The machine must be off for it. */
  off?: true;
}

const has = (s: Snapshot, kind: string): boolean => s.devices.some((d) => d.kind === kind && !d.burnt);

/** A part of the starter set: from the shelf, or from the shop when the shelf has none. */
const fit = (kind: string, name: string): PcTask => ({
  card: 'pc2build',
  off: true,
  done: (s) => has(s, kind),
  goal: (s) =>
    ask.invOf(s, kind).length > 0 ? `Next: ${name}.` : `Next: ${name}. The shelf has none: the Shop sells one.`,
  targets: (s) => (ask.invOf(s, kind).length > 0 ? [INVENTORY_ID, ...installTargets(kind)(s)] : ['hud:shop']),
});

const fanTargets = (s: Snapshot): string[] => {
  const spots = ask.coolerFanSpots(s);
  const fans = ask.invOf(s, 'fan');
  return fans.length > 0
    ? [
        INVENTORY_ID,
        ...fans.map((i) => `inv:${i.id}`),
        ...fans.flatMap((i) => i.freeSlots.filter((x) => spots.includes(x))),
      ]
    : ['hud:shop'];
};

/** The cables to plug in now: a cable of a part that is not there yet waits for it. The network cable comes later. */
const looseCables = (s: Snapshot): string[] =>
  s.cables.filter((c) => c.id !== 'lan' && !c.connected && (c.blocked ?? '') === '').map((c) => c.id);

const cableWords = (n: number): string => (n === 1 ? 'the last cable' : `the cables, ${n} are loose`);

/** A part to buy first and then to fit: it is on the shelf, or its place opens the shop's list. */
const buyThenFit = (kind: string, place: string, spec: string) => (s: Snapshot) =>
  ask.invOf(s, kind).length > 0 ? [INVENTORY_ID, ...installTargets(kind)(s)] : [place, `buy:${spec}`];

const stickBytes = (spec: string): number => {
  const part = getSpec(spec);
  return part !== undefined && 'sizeBytes' in part ? part.sizeBytes : 0;
};

/** The sticks on the shelf that are bigger than the smallest one fitted: one of them adds memory. */
const biggerSticks = (s: Snapshot): Snapshot['inventory'] => {
  const smallest = Math.min(...s.devices.filter((d) => d.kind === 'ram' && !d.burnt).map((d) => stickBytes(d.spec)));
  return ask.invOf(s, 'ram').filter((i) => stickBytes(i.spec) > smallest);
};

/** The place of a stick (its card is the memory shop) and the stick to buy: the big one, that Data clients need, unless the player is short of money. */
const buyMemory = (s: Snapshot): string[] => {
  const big = s.purchases.find((p) => p.id === 'ram2');
  return [
    ...s.devices
      .filter((d) => d.kind === 'ram')
      .map((d) => d.slot)
      .slice(0, 1),
    big?.affordable === true ? 'buy:ram2' : 'buy:ram1',
  ];
};

export const PC_TASKS: readonly PcTask[] = [
  fit('cpu', 'the processor'),
  fit('cooler', 'the heatsink, on the processor'),
  {
    card: 'pc2build',
    off: true,
    done: ask.cpuFanFitted,
    goal: () => 'Next: a fan on the heatsink.',
    targets: fanTargets,
  },
  fit('ram', 'the memory'),
  fit('psu', 'the power supply'),
  {
    card: 'pc2build',
    off: true,
    done: (s) => looseCables(s).length === 0,
    goal: (s) => `Next: ${cableWords(looseCables(s).length)}.`,
    targets: (s) =>
      looseCables(s)
        .slice(0, 1)
        .map((id) => `cable.${id}`),
  },
  {
    card: 'pc2connect',
    done: (s) => !ask.ramShort(s),
    goal: (s) =>
      biggerSticks(s).length > 0
        ? 'Next: drag the bigger memory in.'
        : `Next: a bigger memory stick. The OS needs ${ask.OS_RAM_KB}K.`,
    targets: (s) => (biggerSticks(s).length > 0 ? [INVENTORY_ID, ...swapTargets(biggerSticks(s))] : buyMemory(s)),
  },
  {
    card: 'pc2connect',
    done: (s) => s.storage.length > 0,
    goal: () => 'Next: a drive. An SSD also serves Data clients.',
    targets: buyThenFit('storage', 'bay', 'ssd1'),
  },
  {
    card: 'pc2connect',
    done: (s) => s.os !== null,
    goal: () => 'Next: an OS on the drive.',
    targets: buyThenFit('os', 'bay', 'os1'),
  },
  {
    card: 'pc2connect',
    done: (s) => s.cables.some((c) => c.id === 'lan' && c.connected),
    goal: () => 'Next: the network cable, from the router to the board.',
    targets: () => ['cable.lan'],
  },
  {
    card: 'pc2connect',
    done: (s) => s.powered,
    goal: () => 'Next: press Power.',
    targets: () => ['power'],
  },
];
