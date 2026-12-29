// The one source of advice (docs/UI.md "The next step"): the present problems, the worst first, each with its cause and the one thing that the player can do now. A new
// rule goes here or in a file beside it, never in a screen. What a rule names is open at the player's level, works in the machine and is paid from the money that is
// there. Pure: no DOM, no signals.
import { ranked } from './advice';
import type * as advice from './advice';
import { alertAdvice } from './alertAdvice';
import { badCampaign } from './campaignAdvice';
import { grow } from './grow';
import { coolIt } from './heatFix';
import { limit } from './limit';
import { stopsOf } from './stops';
import { holdsOf } from './work';

type Ask = advice.Ask;
type Advice = advice.Advice;

/** A machine out of view that the heat slows down (the alerts say it of the one in view). */
const hotAway = (a: Ask): Advice[] =>
  a.machines
    .filter((m) => m.id !== a.view && m.powered && m.warnings.some((w) => w.kind === 'hot'))
    .flatMap((m) => {
      const help = coolIt(a, m);
      return help
        ? [
            {
              id: `hot:${m.id}`,
              weight: 'slow',
              cost: 0.5 / a.machines.length,
              machine: m.id,
              head: `The heat slows ${m.name} down`,
              ...help,
            },
          ]
        : [];
    });

/** The place that a part goes into; undefined: the fix is no part, or it needs no place of its own. */
function placeOf({ fix }: Advice): string | undefined {
  const [first] = fix && 'send' in fix.act ? fix.act.send : [];
  return first?.type === 'buyFit' && first.slotId !== undefined ? `${first.machine} ${first.slotId}` : undefined;
}

/** All the advice of this moment. */
export function adviceFor(a: Ask): Advice[] {
  const stops = [...stopsOf(a), ...alertAdvice(a)],
    // (a machine that stands still: what slows it down is no news until it runs)
    down = new Set(stops.filter((x) => x.weight === 'stopped').map((x) => x.machine)),
    holds = [...holdsOf(a), ...hotAway(a), ...badCampaign(a)].filter((x) => x.machine === null || !down.has(x.machine)),
    hasOs = holds.some((x) => x.id === 'no-os'),
    now = [...stops.filter((x) => !hasOs || x.id !== 'desk'), ...holds],
    isCalm = now.every((x) => x.weight === 'slow' && x.id !== 'share'),
    part = isCalm ? limit(a) : null,
    more = isCalm ? grow(a, part) : [];
  const all = ranked([...now, ...more]),
    does = all.map((x) => placeOf(x) ?? (x.fix ? JSON.stringify(x.fix.act) : x.id));
  // (two problems with one fix are one line, and a place gets one part at a time: the first is for the worse problem)
  return all.filter((_, i) => does.indexOf(does[i] ?? '') === i);
}
