// Which machine can do the work of a type of client. The sharing of the router, the clients that a machine brings and the suggested split all ask here, so a machine
// gets, and brings, only what it can serve. Plain functions.

import type { Business } from '@/worker/game/business';
import type { Game } from '@/worker/game/game';
import { partOf } from '../../business/sim/ability';
import { JOB_CLASSES, jobClass } from '../../economy/sim/levels';
import * as ports from './ports';

/** The part of the jobs of a class that this machine can run, 0 to 1, on the network or not. A machine with no OS serves no client. */
export function partHere(g: Game, cls: string): number {
  const c = jobClass(cls);
  return g.os === null || c === undefined
    ? 0
    : g.biz.facts.once(`part ${g.id} ${cls}`, () => partOf(c, g.level, g.capsWith(true)));
}

/** The machines that can do work of this class. The first machine keeps what nobody can do. */
export function doersOf(biz: Business, cls: string): readonly Game[] {
  const can = biz.machines.filter((g) => partHere(g, cls) > 0);
  return can.length > 0 ? can : [biz.first];
}

/** The classes of a type that its clients send by themselves at this level; all of them while none has come yet. */
export function classesNow(type: ports.ClientType, level: number): string[] {
  const ids = ports.CLIENT_PORTS.find((p) => p.id === type)?.classes ?? [],
    all = JOB_CLASSES.filter((c) => c.contract !== true && ids.includes(c.id)),
    now = all.filter((c) => c.firstLevel <= level);
  return (now.length > 0 ? now : all).map((c) => c.id);
}

/** The types of client that the player has for this machine as things are set now (it keeps them while it takes no clients). */
export const typesTo = (g: Game): ports.ClientType[] =>
  ports.CLIENT_PORTS.map((p) => p.id).filter((id) =>
    classesNow(id, g.level).some((cls) => g.biz.routeFor(cls).includes(g)),
  );
