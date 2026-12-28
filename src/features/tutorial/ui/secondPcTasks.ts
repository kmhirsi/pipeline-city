// What the second PC still needs before clients can reach it, in the order to do it (secondPc.ts shows the first open one). It is judged from the parts it
// has now, so it does not matter what the player did first. Pure.

import type { Snapshot } from '@/worker/game/game';
import { getSpec } from '../../board/sim/specs';
import * as ask from './tutorialQueries';
import { INVENTORY_ID } from './tutorialTargets';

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

const tierOf = (i: Snapshot['inventory'][number]): number => getSpec(i.spec)?.tier ?? 0;

/** The best part of a kind on the shelf: the old ones of the first PC may lie next to the new set, and slow memory holds the whole PC back. */
const bestOf = (s: Snapshot, kind: string): Snapshot['inventory'] =>
  ask
    .invOf(s, kind)
    .toSorted((a, b) => tierOf(b) - tierOf(a))
    .slice(0, 1);

/** Drags this part out of the shelf to a free place. */
const drag = (items: Snapshot['inventory']): string[] => [
  INVENTORY_ID,
  ...items.map((i) => `inv:${i.id}`),
  ...items.flatMap((i) => i.freeSlots),
];

/** A part of the starter set: from the shelf, or from the shop when the shelf has none. */
const fit = (kind: string, name: string): PcTask => ({
  card: 'pc2build',
  off: true,
  done: (s) => has(s, kind),
  goal: (s) =>
    ask.invOf(s, kind).length > 0 ? `Next: ${name}.` : `Next: ${name}. The shelf has none: the Shop sells one.`,
  targets: (s) => (ask.invOf(s, kind).length > 0 ? drag(bestOf(s, kind)) : ['hud:shop']),
});

/** A fan of the size that the heatsink takes. */
const fanTargets = (s: Snapshot): string[] => {
  const spots = new Set(ask.coolerFanSpots(s));
  const fan = ask.invOf(s, 'fan').find((i) => i.freeSlots.some((x) => spots.has(x)));
  return fan === undefined
    ? ['hud:shop']
    : [INVENTORY_ID, `inv:${fan.id}`, ...fan.freeSlots.filter((x) => spots.has(x))];
};

/** The cables to plug in now: a cable of a part that is not there yet waits for it. The network cable comes later. */
const looseCables = (s: Snapshot): string[] =>
  s.cables.filter((c) => c.id !== 'lan' && !c.connected && (c.blocked ?? '') === '').map((c) => c.id);

const cableWords = (n: number): string => (n === 1 ? 'the last cable' : `the cables, ${n} are loose`);

/** A part to buy first and then to fit: it is on the shelf, or the Shop sells it. */
const buyThenFit = (kind: string, spec: string) => (s: Snapshot) =>
  ask.invOf(s, kind).length > 0 ? drag(bestOf(s, kind)) : ['hud:shop', `buy:${spec}`];

/** Where such a part is now. */
const from = (s: Snapshot, kind: string): string => (ask.invOf(s, kind).length > 0 ? '' : ' The Shop sells one.');

const stickBytes = (spec: string): number => {
  const part = getSpec(spec);
  return part !== undefined && 'sizeBytes' in part ? part.sizeBytes : 0;
};

/** The sticks on the shelf that are bigger than the smallest one fitted: one of them adds memory. */
const biggerSticks = (s: Snapshot): Snapshot['inventory'] => {
  const smallest = Math.min(...s.devices.filter((d) => d.kind === 'ram' && !d.burnt).map((d) => stickBytes(d.spec)));
  return ask.invOf(s, 'ram').filter((i) => stickBytes(i.spec) > smallest);
};

/** A bigger stick goes onto the small one, not beside it: the slow one would hold the PC back. */
const swapBigger = (s: Snapshot): string[] => {
  const sticks = biggerSticks(s);
  return [...sticks.map((i) => `inv:${i.id}`), ...sticks.flatMap((i) => i.swapSlots)];
};

/** The stick to buy in the Shop: the big one, that Data clients need, unless the player is short of money. */
const buyMemory = (s: Snapshot): string[] => {
  const big = s.purchases.find((p) => p.id === 'ram2');
  return ['hud:shop', big?.affordable === true ? 'buy:ram2' : 'buy:ram1'];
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
        ? 'Next: drag the bigger memory onto the small one.'
        : `Next: a bigger memory stick from the Shop. The OS needs ${ask.OS_RAM_KB}K.`,
    targets: (s) => (biggerSticks(s).length > 0 ? [INVENTORY_ID, ...swapBigger(s)] : buyMemory(s)),
  },
  {
    card: 'pc2connect',
    done: (s) => s.storage.length > 0,
    goal: (s) => `Next: a drive.${from(s, 'storage')} An SSD also serves Data clients.`,
    targets: buyThenFit('storage', 'ssd1'),
  },
  {
    card: 'pc2connect',
    done: (s) => s.os !== null,
    goal: (s) => `Next: an OS on the drive.${from(s, 'os')}`,
    targets: buyThenFit('os', 'os1'),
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
