// What the first server still needs before clients can reach it, in the order to do it (rackGuide.ts shows the first open one). It is judged from the parts it has
// now, so it does not matter what the player did first. The first half rack brings the whole set, a server alone comes without memory, drive and OS: the
// Shop sells what the shelf does not have. Pure.

import type { Snapshot } from '@/worker/game/game';
import * as ask from './tutorialQueries';
import { INVENTORY_ID } from './tutorialTargets';

export interface RackTask {
  card: 'rackOpen' | 'rackFans' | 'rackRear' | 'rackDrive' | 'rackLan' | 'rackOn';
  done: (s: Snapshot) => boolean;
  /** The line under the text: what to do now. */
  goal: (s: Snapshot) => string;
  targets: (s: Snapshot) => string[];
  /** The server must be off for it. */
  off?: true;
}

/** How many of a kind the server gets, how many it must have, and what each is called. */
interface Kit {
  kind: string;
  all: number;
  least: number;
  name: string;
}

const LAN = 'lan';
const count = (s: Snapshot, kind: string): number => s.devices.filter((d) => d.kind === kind && !d.burnt).length;

/** The parts of a kind on the shelf that fit in this server: old ones of a PC may lie next to them. */
const ready = (s: Snapshot, kind: string): Snapshot['inventory'] =>
  ask.invOf(s, kind).filter((i) => i.freeSlots.length > 0);

const complete = (s: Snapshot, { kind, all, least }: Kit): boolean => {
  const n = count(s, kind);
  return n >= all || (n >= least && ready(s, kind).length === 0);
};

/** The first part of the kind on the shelf and the first place for it, or the way to the shop. */
function place(s: Snapshot, kind: string): string[] {
  const [part] = ready(s, kind);
  return part ? [INVENTORY_ID, `inv:${part.id}`, ...part.freeSlots.slice(0, 1)] : ['hud:shop'];
}

const fit = (card: RackTask['card'], kit: Kit): RackTask => ({
  card,
  done: (s) => complete(s, kit),
  goal: (s) => {
    const which = kit.all > 1 ? `${kit.name}, ${count(s, kit.kind) + 1} of ${kit.all}` : kit.name;
    return ready(s, kit.kind).length > 0
      ? `Next: ${which}.`
      : `Next: ${which}. The shelf has none: the Shop sells one.`;
  },
  targets: (s) => place(s, kit.kind),
});

const inside = (kit: Kit): RackTask => ({ ...fit('rackOpen', kit), off: true });

/** The power cords that are out. They go in with their supply, so one is loose only after the player pulled it. */
const looseCords = (s: Snapshot): string[] =>
  s.cables.filter((c) => c.id.startsWith('cord:') && !c.connected).map((c) => c.id);

export const RACK_TASKS: readonly RackTask[] = [
  inside({ kind: 'cpu', all: 1, least: 1, name: 'the processor' }),
  inside({ kind: 'cooler', all: 1, least: 1, name: 'the heatsink, on the processor' }),
  inside({ kind: 'ram', all: 2, least: 1, name: 'the memory' }),
  fit('rackFans', { kind: 'fan', all: 5, least: 4, name: 'the fans' }),
  fit('rackRear', { kind: 'psu', all: 2, least: 1, name: 'the power supplies' }),
  {
    card: 'rackRear',
    done: (s) => looseCords(s).length === 0,
    goal: () => 'Next: the loose power cord.',
    targets: (s) =>
      looseCords(s)
        .slice(0, 1)
        .map((id) => `cable.${id}`),
  },
  fit('rackDrive', { kind: 'storage', all: 1, least: 1, name: 'the drive' }),
  {
    card: 'rackDrive',
    done: (s) => s.os !== null,
    goal: (s) => `Next: the OS, on the drive.${ask.invOf(s, 'os').length > 0 ? '' : ' The Shop sells one.'}`,
    targets: (s) => {
      const [os] = ask.invOf(s, 'os');
      const drive = s.devices.find((d) => d.kind === 'storage' && !d.burnt)?.slot;
      return os ? [INVENTORY_ID, `inv:${os.id}`, ...(drive === undefined ? [] : [drive])] : ['hud:shop'];
    },
  },
  {
    card: 'rackLan',
    done: (s) => s.cables.some((c) => c.id === LAN && c.connected),
    goal: () => 'Next: the network cable, at the rear.',
    targets: () => ['cable.lan'],
  },
  {
    card: 'rackOn',
    done: (s) => s.powered,
    goal: () => 'Next: the power button.',
    targets: () => ['server.power', 'power'],
  },
];
