// For the tests of the kernel's network jobs: a machine with a link.
import { assert } from 'vitest';
import { serverRig } from '@/features/cpu/sim/multicore/serverkit';
import { JobState, OS_HEADER, OS_HEADER_BASE } from '@/core/sim/memmap';
import { must } from '@/core/sim/must';
import type { Game } from '@/worker/game/game';
import { idle, until } from '@/worker/game/kernel.testkit';

/** The machine on the net, on a fast line that loses the share `loss` of the segments. */
export function online(g: Game, loss = 0): Game {
  g.money = 1_000_000;
  g.cfg.wireLoss = loss;
  const router = g.purchase('router3');
  assert(router.ok && g.install(router.invId).ok, 'the router');
  assert(g.purchase('isp4').ok, 'the plan');
  assert(g.connectCable('lan').ok, 'the cable');
  until(g, () => g.linkUsable);
  return g;
}

/** A server with one processor, on and idle. */
export function server(os: string): Game {
  const g = serverRig({ cpu: 'cpus1', sockets: 1, os });
  g.powerButton();
  until(g, idle(g));
  return g;
}

export const offer = (g: Game): number => {
  g.enqueue({ template: 'cli.log', scale: 2, net: true });
  return must(g.offersQ.waiting().at(-1), 'the offer').id;
};
export const stateOf = (g: Game, id: number): number | undefined => g.kernelJobs().find((j) => j.key === id)?.state;
/** The kernel starts no job while this is on: as when every program slot is busy. */
export const hold = (g: Game, on: boolean): void => {
  const slots = on ? 0 : g.osProgramSlots(must(g.os, 'the OS').spec);
  g.machine.bus.poke32(OS_HEADER_BASE + 4 * OS_HEADER.PROGRAM_SLOTS, slots);
};
/** An offer that has come in and waits in the kernel's queue. */
export const queued = (g: Game): number => {
  const id = offer(g);
  until(g, () => stateOf(g, id) === JobState.Queued && g.spool.some((k) => k.id === id));
  return id;
};
