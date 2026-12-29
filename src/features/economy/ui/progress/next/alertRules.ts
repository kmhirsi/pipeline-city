// The cure of each alert of the machine in view (docs/UI.md "The next step"): a cable, a part, a lower clock, a restart. Pure.
import type { Alert } from '@/features/board/sim/alerts/types';
import type { Snapshot, ToSim } from '@/worker/protocol';
import { boardId } from '../../shop/pickerKinds';
import { shortName } from '../../shop/pickerText';
import type { PickerKind } from '../../shop/pickerTypes';
import * as heatFix from './heatFix';
import * as partNext from './partNext';
import * as rules from './partRules';
import * as spare from './spare';

const SEAT = 'seat.';

/** The cables that are out and can go in, but for the two that no start needs. */
const loose = ({ cables }: Snapshot): string[] =>
  cables.filter((c) => !c.connected && (c.blocked ?? '') === '' && c.id !== 'lan' && c.id !== 'video').map((c) => c.id);

/** The cables of the alert, or all the loose ones of a machine that does not start for them: one press for the whole trouble. */
const plugIn: rules.Rule = ({ s, view: machine }, alert) => {
  const seat = alert.at?.startsWith(SEAT) === true ? alert.at.slice(SEAT.length) : undefined,
    own = alert.cable ?? seat,
    all = alert.level === 'bad' ? loose(s) : [],
    cables = all.length > 0 ? all : [own ?? ''].filter((c) => c !== '');
  return cables.length === 0
    ? null
    : {
        why: alert.text,
        fix: {
          label: cables.length === 1 ? 'Plug it in' : 'Plug them in',
          act: { send: cables.map((cable) => ({ type: 'connectCable', cable, machine })) },
          undo: cables.toReversed().map((cable) => ({ type: 'disconnectCable', cable, off: true, machine })),
          done: cables.length === 1 ? 'The cable is in' : 'The cables are in',
        },
      };
};

const missing: rules.Rule = (a, { wants }) =>
  wants === null || wants === 'display' ? null : spare.another(a, wants, null);

const dead: rules.Rule = (a, { part }) => {
  const d = a.s.devices.find((x) => x.id === part);
  return d && d.kind !== 'display' ? spare.another(a, d.kind, d.spec) : null;
};

const cooler: rules.Rule = (a) => {
  const m = a.machines.find((x) => x.id === a.view);
  return heatFix.overclocked(a.s, a.view) ?? (m ? heatFix.coolIt(a, m) : null);
};

/** The network cable goes into the faster card. */
const toCard: rules.Rule = ({ s, view: machine }, { part }) => {
  const to = (port: string): ToSim[] => [
    { type: 'disconnectCable', cable: 'lan', machine },
    { type: 'connectCable', cable: 'lan', port, machine },
  ];
  return part === null
    ? null
    : {
        why: 'The network cable is in the slower jack.',
        fix: {
          label: 'Move the cable',
          act: { send: to(part) },
          undo: to(s.net.port.deviceId ?? 'board'),
          done: 'The network card has the cable',
        },
      };
};

const restart: rules.Rule = ({ view: machine }, { text }) => ({
  why: text,
  fix: { label: 'Restart it', act: { send: [{ type: 'powerCycle', machine }] }, done: 'It starts again' },
});

const more =
  (kind: PickerKind): rules.Rule =>
  (a) => {
    const part = partNext.helpFor(a.s, kind);
    return part && spare.withPart(a, part.part, `The ${shortName(part.part.name)} ${part.does}.`);
  };

/** The card of the thing says what to do: a rare trouble, or one that asks for a choice. */
const look: rules.Rule = (_, alert) => ({
  why: alert.fix === '' ? alert.text : alert.fix,
  fix: { label: 'Show me', act: { go: { to: 'alert', alert } } },
});

/** The rule of each alert that is a trouble now. */
const RULES: Readonly<Record<string, rules.Rule>> = {
  'atx-out': plugIn,
  'cpu-power-out': plugIn,
  'mains-out': plugIn,
  'pump-out': plugIn,
  'leads-out': plugIn,
  'cord-out': plugIn,
  'fan-out': plugIn,
  burnt: dead,
  'board-dead': (a) => spare.another(a, 'board', boardId(a.s.boardTier)),
  'psu-trip': rules.BIGGER,
  'psu-tripped': rules.BIGGER,
  'psu-brownout': rules.BIGGER,
  'pcie-leads': rules.BIGGER,
  'vrm-burn': rules.BOARD,
  'vrm-overload': rules.BOARD,
  'ram-vrm-burn': rules.BOARD,
  'ram-vrm-overload': rules.BOARD,
  'slow-stick': rules.oldStick,
  'card-unused': toCard,
  'key-ignored': restart,
  'memory-full': more('ram'),
  'link-down': look,
};

/** Troubles that have their advice elsewhere (`stops.ts`), so the alert adds none. */
const ELSEWHERE: ReadonlySet<string> = new Set(['breaker', 'power-cut', 'lan-out', 'no-jack']);

export function ruleOf(alert: Alert): rules.Rule | undefined {
  if (ELSEWHERE.has(alert.id)) {
    return undefined;
  }
  const known = RULES[alert.id];
  if (alert.id.includes('hot-')) {
    return cooler;
  }
  if (known || alert.level !== 'bad') {
    return known;
  }
  if (alert.id.startsWith('health:')) {
    return restart;
  }
  return alert.wants === null ? look : missing;
}

const FREE: ReadonlySet<rules.Rule> = new Set([plugIn, restart, look, rules.oldStick, toCard]);

/** Do the parts take more than the supply or the board gives? */
export const needsRoom = (alert: Alert): boolean => [rules.BIGGER, rules.BOARD].some((r) => r === ruleOf(alert));

/** Is a part the cure? Then only the advice may name it: it knows what the player can have. */
export function needsPart(alert: Alert): boolean {
  const rule = ruleOf(alert);
  return rule !== undefined && !FREE.has(rule);
}
