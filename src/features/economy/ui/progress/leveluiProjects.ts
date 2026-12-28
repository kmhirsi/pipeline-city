// What a player with PCs saves for before the first rack (GAME.md "From level 14 to the half rack"): one project after the other, and each one makes the income
// jump. Without this line a player saves an hour for the rack while the income stands still. Pure: no DOM, no signals.

import type { MachineSummary, Snapshot } from '@/worker/game/game';
import { fmtMoney } from '@/core/ui/logic';
import { getSpec } from '@/features/board/sim/specs';
import { getOsSpec } from '@/features/os/sim';
import { unlockLevelOf } from '../../sim/levels';
import * as goals from './leveluiGoal';
import type { LevelGoal } from './leveluiGoal';

/** The processor with eight threads, and the OS that gives them to one job. */
const CPU = 'cpu5s';
const OS = 'os4';

type Player = Pick<
  Snapshot,
  'purchases' | 'money' | 'level' | 'inventory' | 'devices' | 'os' | 'rackNet' | 'sharing' | 'site'
>;

interface Lack {
  cpu: boolean;
  os: boolean;
}

/** What the PC in view lacks to run one job on many threads. */
function lackOfView(s: Player): Lack {
  const spec = getSpec(s.devices.find((d) => d.kind === 'cpu')?.spec ?? '');
  return { cpu: spec?.kind !== 'cpu' || (spec.cores ?? 1) < 2, os: (s.os?.tier ?? 0) < 4 };
}

/** The same for a PC of several: its account lists what Compute jobs need. */
function lackOf(m: MachineSummary): Lack {
  const needs = m.lacks.compute ?? [];
  return { cpu: needs.some((n) => n.kind === 'cores'), os: needs.some((n) => n.kind === 'os') };
}

const lacks = (l: Lack): boolean => l.cpu || l.os;

/** `where`: the PC they are for, when there are two. A part on the shelf is paid for. */
function threadsGoal(s: Player, lack: Lack, where: string): LevelGoal {
  const has = (id: string): boolean => s.inventory.some((i) => i.spec === id),
    cpu = lack.cpu && !has(CPU),
    os = lack.os && !has(OS),
    price = (cpu ? (getSpec(CPU)?.price ?? 0) : 0) + (os ? (getOsSpec(OS)?.price ?? 0) : 0),
    parts = [lack.cpu ? 'CPU' : '', lack.os ? 'OS 4' : ''].filter((x) => x !== '').join(' and ');
  const buy = { at: cpu ? CPU : OS, price, ready: s.money >= price };
  return buy.ready
    ? { need: `You can give ${where} 8 threads`, gain: `with ${lack.cpu ? 'a ' : ''}${parts}`, ...buy }
    : { need: `8 threads for ${where}`, gain: `${parts}, ${fmtMoney(s.money)} of ${fmtMoney(price)}`, ...buy };
}

/** The next project until the first rack can be bought, or null: a PC with many threads, one more PC, the load balancer between them, then the threads of the other one. */
export function projectGoal(s: Player, machines: readonly MachineSummary[]): LevelGoal | null {
  const rack = s.purchases.find((p) => p.id === 'rack1');
  if (s.level.level < unlockLevelOf(CPU) || rack === undefined || rack.affordable || s.site.racks.length > 0) {
    return null;
  }
  const pcs = machines.filter((m) => m.kind === 'pc'),
    [first] = pcs;
  if (first === undefined || pcs.length === 1) {
    const lack = lackOfView(s);
    return lacks(lack) ? threadsGoal(s, lack, first?.name ?? 'your PC') : goals.pcGoal(s, machines);
  }
  const slow = pcs.find((m) => lacks(lackOf(m)));
  if (slow !== undefined && pcs.every((m) => lacks(lackOf(m)))) {
    return threadsGoal(s, lackOf(slow), slow.name);
  }
  const balancer = s.rackNet?.balancer;
  // (while the router shares the clients itself a load balancer has no work)
  if (balancer?.owned === false && s.sharing?.mode === 'hand') {
    const { price } = balancer;
    return {
      need: 'Share the clients between your PCs',
      gain: `a load balancer, ${fmtMoney(price)}`,
      at: 'balancer',
      price,
      ready: s.money >= price,
    };
  }
  return slow === undefined ? null : threadsGoal(s, lackOf(slow), slow.name);
}

/** What the player saves for now, in any part of the game, or null. At the last level the level bar says it. */
export const projectOf = (s: Snapshot, machines: readonly MachineSummary[]): LevelGoal | null =>
  s.level.next === null ? null : (projectGoal(s, machines) ?? goals.pcGoal(s, machines) ?? goals.rackGoal(s));
