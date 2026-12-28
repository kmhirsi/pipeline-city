/* oxlint-disable import/max-dependencies -- the one place that chooses: it asks the alerts, the shelf, the room, the projects and the jobs */
// The one thing to do next, and why: the line under the level bar (docs/UI.md "The next step"). It is the only place that chooses. What it chooses from comes from
// where it is known already: the alerts of the machine, the shelf, the projects a player saves for, and the cause of the Jobs window. Pure: no DOM, no signals.

import type { Thing } from '@/app/placeChoices';
import type { Alert } from '@/features/board/sim/alerts/types';
import { causeOf } from '@/features/jobs/ui/window/cause';
import type * as causes from '@/features/jobs/ui/window/cause';
import { wayOf } from '@/features/jobs/ui/window/way';
import type * as way from '@/features/jobs/ui/window/way';
import { rackName } from '@/worker/game/site/racks';
import type { MachineSummary, Snapshot } from '@/worker/protocol';
import { fmtMoney } from '@/core/ui/logic';
import type { PickerKind } from '../../shop/pickerTypes';
import { shortName } from '../../shop/pickerText';
import { projectOf } from '../leveluiProjects';
import type { LevelGoal } from '../leveluiGoal';
import * as partNext from './partNext';
import { isRoomFull, roomStep } from './roomStep';

/** Where a press on the line leads. */
export type Go =
  | { to: 'alert'; alert: Alert }
  | { to: 'cause'; cause: Pick<causes.Cause, 'goal' | 'machine'> }
  | { to: 'shop'; part: string }
  | { to: 'level'; level: number }
  | { to: 'place'; thing: Thing }
  | { to: 'parts' | 'room' | 'ports' | 'marketing' };

export interface NextStep {
  /** The same advice has the same id while its numbers move. */
  id: string;
  /** What to do. */
  need: string;
  /** Why, or how far it is. */
  why: string;
  go: Go;
  /** It costs money now: it does not wait for its turn. */
  urgent?: true;
}

export interface Ask {
  s: Snapshot;
  machines: readonly MachineSummary[];
  /** Of the machine in view. */
  alerts: readonly Alert[];
  /** The part on the shelf that is better than the one in the machine. */
  shelf: Snapshot['inventory'][number] | undefined;
}

/** The warnings that slow a machine down or cut it off: a new part does not help while one of them stands. */
const SLOWS: ReadonlySet<string> = new Set([
  'hot-throttle',
  'hot-errors',
  'psu-brownout',
  'fan-out',
  'lan-out',
  'link-down',
  'no-jack',
  'vrm-overload',
  'ram-vrm-overload',
]);
/** What to do about an alert that has its fix in its message alone. */
const FIX: Readonly<Record<string, string>> = {
  'vrm-overload': 'Fit a better board, or lower the CPU clock',
  'ram-vrm-overload': 'Fit a better board, or fewer memory sticks',
};
/** A part that costs this share of the project or less does not hold it up. */
const SMALL = 1 / 4;
/** With less work than this the machine has time for more clients. */
const QUIET = 0.6;

const plain = (text: string): string => text.replace(/\.$/u, '');

function fixOf(alert: Alert): NextStep {
  const fix = alert.fix === '' ? (FIX[alert.id] ?? '') : alert.fix;
  return {
    id: `alert:${alert.id}`,
    need: plain(fix === '' ? alert.title : fix),
    why: plain(fix === '' ? alert.text : alert.title),
    go: { to: 'alert', alert },
    ...(alert.level === 'bad' ? { urgent: true } : {}),
  };
}

/** A breaker that let go: all that hangs on it is dark. */
function breaker({ s }: Ask): NextStep | null {
  const { cut, circuits } = s.site.power,
    off = cut ? undefined : circuits.find((c) => c.owned && !c.closed);
  return off
    ? {
        id: 'breaker',
        need: 'Switch the breaker on again',
        why: `${off.name} is off`,
        go: { to: 'room' },
        urgent: true,
      }
    : null;
}

/** A PC or a rack that is paid for and stands nowhere: it earns nothing in Parts. */
function placeIt({ s, machines }: Ask): NextStep | null {
  const pc = machines.find((m) => m.place === null),
    rack = s.site.racks.find((r) => r.place === null),
    thing = pc ? { machine: pc.id } : rack && { rack: rack.id },
    name = pc?.name ?? `the ${rack ? rackName(rack.id) : ''}`;
  return thing
    ? { id: 'place', need: `Put ${name} in the room`, why: 'it waits in Parts', go: { to: 'place', thing } }
    : null;
}

const fit = (name: string): NextStep => ({
  id: 'shelf',
  need: `Fit the ${shortName(name)}`,
  why: 'it waits in Parts',
  go: { to: 'parts' },
});

const goalStep = ({ need, gain, at }: LevelGoal): NextStep => ({
  id: `goal:${at ?? need}`,
  need,
  why: gain,
  go: at === undefined || at === 'balancer' ? { to: 'ports' } : { to: 'shop', part: at },
});

/** "Get a faster CPU" as a thing: "a faster CPU". */
const thing = (label: string): string =>
  label.replace(/^(?:Get|Add) /u, '').replace(/^Find it .*$/u, 'the part for it');
const capital = (x: string): string => x.charAt(0).toUpperCase() + x.slice(1);

/** The part that holds the work up. */
const LIMIT: Partial<Record<PickerKind, string>> = {
  cpu: 'your CPU is the limit',
  ram: 'your memory is the limit',
  gpu: 'your graphics card is the limit',
  os: 'your OS is the limit',
  isp: 'your internet plan is the limit',
  router: 'your router is the limit',
};
/** Why a part is the next thing: it is the limit, or a job needs it to run at all. */
const whyPart = (cause: causes.Cause, kind: PickerKind): string =>
  (cause.head.includes('cannot run') ? undefined : LIMIT[kind]) ?? plain(cause.head);

/** `price`: what it takes to do it now; null when money is not what is missing. */
interface Advice {
  step: NextStep;
  price: number | null;
  ready: boolean;
}

/** One part, with where the press leads: to buy, to save for, or to wait for. */
interface Wish extends Omit<partNext.Named, 'part'> {
  part: partNext.Named['part'] | undefined;
  cause: Pick<causes.Cause, 'goal' | 'machine'>;
}

function wishAdvice(s: Snapshot, { kind, part, label, why, cause }: Wish): Advice {
  const id = `part:${kind}`,
    price = part?.price ?? 0;
  if (part?.state === 'level' && part.lock) {
    const { level } = part.lock;
    return {
      step: { id, need: `${capital(thing(label))} comes at level ${level}`, why, go: { to: 'level', level } },
      price: null,
      ready: false,
    };
  }
  if (part?.state === 'crate') {
    return { step: fit(part.name), price: null, ready: true };
  }
  if (part?.state === 'poor') {
    const have = `${fmtMoney(s.money)} of ${fmtMoney(price)}`;
    return {
      step: { id, need: `Save for ${thing(label)}`, why: `${why}: ${have}`, go: { to: 'shop', part: part.specId } },
      price,
      ready: false,
    };
  }
  return { step: { id, need: label, why, go: { to: 'cause', cause } }, price, ready: true };
}

const wishFor = (s: Snapshot, named: partNext.Named): Advice =>
  wishAdvice(s, { ...named, cause: { goal: { to: 'shop', kind: named.kind }, machine: null } });

/** The part that the cause asks for, or what it needs first. While the player cannot have it, a part on sale that earns clearly more now comes before it. */
function partAdvice(s: Snapshot, cause: causes.Cause, kind: PickerKind): Advice {
  const part = partNext.partOf(s, kind),
    before = part ? partNext.firstFor(s, part) : null,
    label = cause.goal.to === 'shop' ? cause.label : 'Get a faster CPU',
    main = before ? wishFor(s, before) : wishAdvice(s, { kind, part, label, why: whyPart(cause, kind), cause }),
    beside = main.ready ? null : partNext.besideNow(s, main.price ?? Infinity);
  return beside ? wishFor(s, beside) : main;
}

/** The button of the Jobs window says where it leads; the line says what to do there. */
function needOf({ goal, head, label }: causes.Cause): string {
  if (goal.to !== 'room') {
    return label;
  }
  const off = /^(?<name>.+) is off\.$/u.exec(head)?.groups?.['name'];
  if (goal.at === 'tray') {
    return 'Put a key into the PC';
  }
  return off === undefined ? label : `Switch ${off === 'Every machine' ? 'the machines' : off} on`;
}

/** What the cause of the Jobs window asks for. */
function causeAdvice(s: Snapshot, cause: causes.Cause): Advice {
  const { goal, machine } = cause,
    why = plain(cause.head),
    trouble = goal.to === 'room' && goal.at === 'case' ? { urgent: true as const } : {};
  // (the shop's list is known for the machine in view alone)
  if (machine === null && goal.to === 'shop') {
    return partAdvice(s, cause, goal.kind);
  }
  if (machine === null && goal.to === 'past' && partNext.partOf(s, 'cpu')?.state === 'level') {
    return partAdvice(s, cause, 'cpu');
  }
  return {
    step: { id: `cause:${cause.label}`, need: needOf(cause), why, go: { to: 'cause', cause }, ...trouble },
    price: null,
    ready: goal.to !== 'past',
  };
}

/** Jobs wait, so the business has a limit; with none waiting a faster part would stand still more. */
function limit({ s, machines }: Ask, w: way.Way): Advice | null {
  const next = (kind: PickerKind): 'now' | 'never' | number => {
      const part = partNext.partOf(s, kind);
      if (part === undefined || part.state === 'locked') {
        return 'never';
      }
      return part.state === 'level' ? (part.lock?.level ?? 'never') : 'now';
    },
    cause = w.door.length + w.line.length > 0 ? causeOf({ s, machines, only: null, w, next }) : null;
  return cause && causeAdvice(s, cause);
}

/** No job waits and the machines have time: more clients are the way up, once the laptop can call them. */
function moreClients({ s }: Ask, w: way.Way): NextStep | null {
  const { business } = s,
    calls = business?.market?.campaigns.some((c) => !c.over) === true;
  return business?.market && !calls && w.each !== null && w.door.length === 0 && business.accounts.busy < QUIET
    ? { id: 'clients', need: 'Find more clients', why: 'your PC has time for more jobs', go: { to: 'marketing' } }
    : null;
}

/** What cannot wait for a better part: trouble, what slows a machine down, and a part that is paid for. */
function atOnce(a: Ask): NextStep | null {
  const alert = a.alerts.find((x) => x.level === 'bad') ?? a.alerts.find((x) => SLOWS.has(x.id)),
    trouble = breaker(a) ?? (alert && fixOf(alert));
  return trouble ?? placeIt(a) ?? (a.shelf ? fit(a.shelf.name) : null);
}

/** The part comes before the project when it is small beside it: it makes the money for it. */
function partFirst({ step, ready, price }: Advice, project: LevelGoal | null): boolean {
  const small = ready && (price ?? 0) <= (project?.price ?? Infinity) * SMALL;
  return step.urgent === true || (small && project?.ready !== true);
}

/** The next step, or null: the level alone is the goal, and clients come by themselves. */
export function nextStep(a: Ask): NextStep | null {
  const first = atOnce(a);
  if (first) {
    return first;
  }
  const w = wayOf({ s: a.s, machines: a.machines, only: null }),
    found = limit(a, w),
    advice = found?.step.id === 'part:cpu' && isRoomFull(a.s) ? null : found,
    project = projectOf(a.s, a.machines),
    room = roomStep(a.s, a.machines);
  if (room && advice?.step.urgent !== true) {
    return room;
  }
  if (advice && partFirst(advice, project)) {
    return advice.step;
  }
  return project ? goalStep(project) : (advice?.step ?? moreClients(a, w));
}
