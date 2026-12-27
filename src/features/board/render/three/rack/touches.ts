// What is heard of a server's movements (docs/render/rack.md "The touches"): each movement of `moves.ts` has marks at the seconds where something lets go,
// leaves its seat or lands, and a pose that passes a mark reports it (`contacts.ts`), whoever drives the pose. Pure but for the report.
import * as heard from '@/app/audio/contacts';
import { motionFor, motionSeconds, touchesIn } from '../buildmotion';
import type { Leads } from './handparts';
import * as moves from './moves';
import type { ServerPose, Step } from './poses';

type At = heard.ServerContact['at'];
/** A mark: the seconds along the way out, what happens there on the way out, and on the way in. */
type Mark = readonly [sec: number, out: At | null, back: At | null];
interface Heard {
  move: Pick<moves.Move, 'sec'>;
  marks: readonly Mark[];
}

/** The screws of a part come out one after the other from the start, `each` seconds a screw, and go in the same way back. */
const screws = (n: number, each: number): Mark[] =>
  Array.from({ length: n }, (_, k): Mark[] => [
    [k * each, 'free', null],
    [(k + 1) * each, null, 'fix'],
  ]).flat();

/** The steps that move by `moves.ts`. A stick and a card move as in the PC (`PC_PARTS`). */
const HEARD: Readonly<Record<Exclude<Step, 'card' | 'dimm'>, Heard>> = {
  slide: {
    move: moves.SLIDE,
    marks: [
      [0, 'free', null],
      [0.3, 'off', 'fix'],
      [0.36, null, 'seat'],
      [1.8, null, 'run'],
      [1.86, 'stop', 'back'],
    ],
  },
  arm: { move: moves.ARM, marks: [[0.02, 'free', 'fix']] },
  lid: {
    move: moves.LID,
    marks: [
      [0, 'free', null],
      [0.3, null, 'fix'],
      [0.48, 'off', 'seat'],
    ],
  },
  guide: { move: moves.GUIDE, marks: [[0.05, 'off', 'seat']] },
  riser: {
    move: moves.RISER,
    marks: [
      [0, 'free', null],
      [0.08, null, 'fix'],
      [0.24, 'off', 'seat'],
    ],
  },
  heatsink: { move: moves.HEATSINK, marks: [...screws(4, 0.32), [1.36, 'off', 'seat']] },
  plate: { move: moves.PLATE, marks: [...screws(3, 0.25), [0.8, 'off', 'seat']] },
  cpu: {
    move: moves.PROCESSOR,
    marks: [
      [0, 'free', null],
      [0.05, null, 'seat'],
      [0.95, 'off', null],
    ],
  },
  fan: {
    move: moves.FAN,
    marks: [
      [0, 'free', null],
      [0.05, null, 'fix'],
      [0.24, 'off', 'seat'],
    ],
  },
  caddy: {
    move: moves.CADDY,
    marks: [
      [0.1, null, 'fix'],
      [0.2, 'off', null],
      [0.38, null, 'seat'],
    ],
  },
  psu: {
    move: moves.SUPPLY_MOVE,
    marks: [
      [0.2, 'free', null],
      [0.4, 'off', 'seat'],
    ],
  },
};
const PC_PARTS = { card: 'nic', dimm: 'ram' } as const;

/** A pose that goes this far at once was set, not moved: a server that went out of sight, or a view without a game. */
const JUMP = 0.6;

/** The part `step` went from `was` to `now` (0 in its place, 1 out). */
function passed(step: Step, was: number, now: number): void {
  if (Math.abs(now - was) >= JUMP) {
    return;
  }
  const out = now > was;
  if (step === 'card' || step === 'dimm') {
    const m = motionFor(PC_PARTS[step]),
      sec = motionSeconds(m),
      [from, to] = out ? [was * sec, now * sec] : [(1 - was) * sec, (1 - now) * sec];
    for (const at of touchesIn(m, out ? 'out' : 'in', { from, to })) {
      heard.contact({ what: 'part', kind: PC_PARTS[step], at });
    }
    return;
  }
  const { move, marks } = HEARD[step],
    [a, b] = [was * move.sec, now * move.sec];
  for (const [sec, going, coming] of marks) {
    const at = out ? going : coming;
    if (at && (out ? a <= sec && sec < b : b <= sec && sec < a)) {
      heard.contact({ what: 'server', step, at });
    }
  }
}

/** The pose each server was last heard in: the one it stands in may be the very object that its hands write in. */
const LAST = new WeakMap<ServerPose, Map<Step, number[]>>();
const OUTSIDE: readonly Step[] = ['slide', 'arm', 'lid', 'caddy', 'psu'],
  INSIDE: readonly Step[] = ['guide', 'riser', 'card', 'dimm', 'heatsink', 'plate', 'cpu', 'fan'],
  ALL = [...OUTSIDE, ...INSIDE];

/** A lead at a server's rear (`handparts.ts` `LEADS`) went from `was` to `now`: its plug comes free as it starts to move, and is home at the end. */
export function takeLeads(was: Leads, now: Leads): void {
  for (const [k, u] of now.entries()) {
    const from = was[k] ?? u,
      cable = ['cord:psu-bay0', 'cord:psu-bay1'][k] ?? 'lan';
    if (from !== u && Math.abs(u - from) < JUMP && (from === 0 || u === 0)) {
      heard.contact({ what: 'plug', cable, at: u === 0 ? 'in' : 'out' });
    }
  }
}

/** A server at `at` takes what `to` names (returned), and what it passes on the way is heard. */
export function takePose(at: ServerPose, to: Partial<ServerPose>): ServerPose {
  Object.assign(at, to);
  const last = LAST.get(at) ?? new Map<Step, number[]>();
  LAST.set(at, last);
  for (const step of ALL) {
    const now = [at[step]].flat(),
      was = last.get(step);
    if (was?.every((u, k) => u === now[k]) !== true) {
      last.set(step, now);
      for (const [k, u] of (was ?? []).entries()) {
        passed(step, u, now[k] ?? u);
      }
    }
  }
  return at;
}
