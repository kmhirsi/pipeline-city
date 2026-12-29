// What part of each type's requests the PC can run, and what the rest needs.

import { needsMet, NO_CAPS } from '../../economy/sim/levels';
import { JOB_TICKS, jobTicks } from '../../economy/sim/jobTicks';
import type { JobClassDef } from '../../economy/sim/levelsClasses';
import type { Caps } from '../../economy/sim/levelsNeed';
import { classBlocked, JOB_DEX, taskLevel, taskNeeds } from '../../jobs/sim/jobdex';
import type { Game } from '@/worker/game/game';
import { eachType, typeOfClass } from './clientTypes';
import type { Ability, ClientType } from './types';

/** The kinds of job a class sends at `level`, each with its share of the class, what it needs and the time that the almanac gives it. */
export function kindsOf(
  c: JobClassDef,
  level: number,
): { share: number; needs: JobClassDef['needs']; ticks: number }[] {
  const open = JOB_DEX.filter((e) => e.cls === c.id && e.planned !== true && taskLevel(e) <= level);
  const total = open.reduce((n, e) => n + (e.weight ?? 1), 0);
  return total === 0 || classBlocked(c, level, new Set())
    ? [{ share: 1, needs: c.needs, ticks: jobTicks({ ...c, type: c.id, cls: c.id }) }]
    : open.map((e) => ({ share: (e.weight ?? 1) / total, needs: taskNeeds(e), ticks: JOB_TICKS[e.id] ?? 0 }));
}

/** The part of the jobs of a class (0 to 1) that a machine with these parts can run. */
export function partOf(c: JobClassDef, level: number, have: Caps): number {
  return kindsOf(c, level).reduce((sum, { share, needs }) => sum + (needsMet(needs, have).ok ? share : 0), 0);
}

/** What a machine can offer while its link is up (one that is off counts as linked: it says nothing of the work it can do). */
export const capsLinked = (g: Game): Caps => g.capsWith(g.linkUsable || (g.networkLinked && !g.powered));

/** `capsFor`: what each machine that gets this class of job can offer (one by the router's port table, or the group of the load balancer). */
export function abilities(
  mix: readonly (readonly [JobClassDef, number])[],
  level: number,
  capsFor: (cls: string) => readonly Caps[],
): Record<ClientType, Ability> {
  const sum = eachType(() => ({ all: 0, can: 0, missing: new Set<string>() }));
  for (const [c, weight] of mix) {
    const at = sum[typeOfClass(c.id)];
    const caps = capsFor(c.id);
    for (const { share, needs } of kindsOf(c, level)) {
      const all = caps.map((have) => needsMet(needs, have));
      const met = all.find((m) => m.ok) ?? all[0] ?? needsMet(needs, NO_CAPS);
      at.all += weight * share;
      at.can += met.ok ? weight * share : 0;
      for (const m of met.missing) {
        at.missing.add(m);
      }
    }
  }
  return eachType((t) => ({ can: sum[t].all > 0 ? sum[t].can / sum[t].all : 0, missing: [...sum[t].missing] }));
}
