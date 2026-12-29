// What a forecast means, in one word. The laptop and the adviser both ask here, so that one never advises what the other warns of.

import type { CampaignPlan, MarketSnap, Plan, TypeSnap } from './snapTypes';

/** `cannot`: no machine can run this work. `unknown`: no job of it is done yet. `unsure`: it can win or lose. */
export type Verdict = 'cannot' | 'unknown' | 'pays' | 'unsure' | 'loses';

export function verdictOf(t: Pick<TypeSnap, 'can'>, { gain, give }: Pick<Plan, 'gain' | 'give'>): Verdict {
  if (t.can <= 0) {
    return 'cannot';
  }
  if (gain === null) {
    return 'unknown';
  }
  if (Math.abs(gain) <= give) {
    return 'unsure';
  }
  return gain > 0 ? 'pays' : 'loses';
}

/** From here a machine has no time left, and with this part of the clients turned away it has too little. */
const FULL = 0.93;
const AWAY = 0.05;

export type Room = 'free' | 'nearly' | 'none';

/** Whether the machines have time for the jobs of a plan. */
export function roomOf({ busy, away }: Pick<Plan, 'busy' | 'away'>): Room {
  if (away > AWAY) {
    return 'none';
  }
  return busy > FULL ? 'nearly' : 'free';
}

/** The new campaign that should bring the most, of those that likely pay; null: none does. One that takes the place of another is not looked at. */
export function bestCampaign(m: MarketSnap): { type: TypeSnap; plan: CampaignPlan } | null {
  const all = m.types
    .filter((t) => t.here && t.stop === null)
    .flatMap((type) => type.campaigns.map((plan) => ({ type, plan })))
    .filter(({ type, plan }) => plan.replaces === null && verdictOf(type, plan) === 'pays');
  return all.toSorted((a, z) => (z.plan.gain ?? 0) - (a.plan.gain ?? 0))[0] ?? null;
}

/** The campaign that loses the most money, by the same forecast; null: none does. */
export function worstCampaign(m: MarketSnap): { type: TypeSnap; id: number; loses: number } | null {
  const all = m.campaigns.flatMap((c) => {
    const type = m.types.find((t) => t.id === c.type);
    const stop = c.over ? null : type?.stop;
    return type && stop && verdictOf({ can: 1 }, stop) === 'pays' ? [{ type, id: c.id, loses: stop.gain ?? 0 }] : [];
  });
  return all.toSorted((a, z) => z.loses - a.loses)[0] ?? null;
}
