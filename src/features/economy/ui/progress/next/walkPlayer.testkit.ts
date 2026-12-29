// The player of the walk: he presses what the adviser gives, and looks at the other screens on the way (not a test file).
import { assert } from 'vitest';
import { alertWay } from '@/features/board/ui/alerts/pickAlert';
import { leadOf } from '@/features/board/ui/overview/leadModel';
import { reputationChip } from '@/features/economy/ui/reputation';
import { nextIn } from '@/features/jobs/ui/window/goTo';
import { Game } from '@/worker/game/game';
import type { HostState } from '@/worker/host';
import type { Advice, Ask, Go } from './advice';
import { undoOf } from './nextGo';
import * as kit from './walk.testkit';

/** After a press the game has this long to do it: a part waits for the job at work, and a machine takes a moment to start. */
const TIME = 120;
const ADVICE_WORDS = /\blevel \d|\bbuy\b|\braise the price|share them|\bupgrade\b/iu;

/** What the other places say at this moment: facts, and nothing to buy or to do that this list does not have. */
function others({ s, alerts, machines }: Ask): string[] {
  const lead = leadOf({
    name: 'PC 1',
    powered: s.powered,
    starts: false,
    idle: false,
    alerts,
    heat: null,
    slow: null,
    kindOf: () => 'cpu',
  });
  return [
    ...(lead.act?.do === 'look' ? [] : [lead.text]),
    reputationChip(s).title,
    ...machines.flatMap((m) => m.warnings.map((w) => w.text)),
  ].filter((text) => ADVICE_WORDS.test(text));
}

/** Two pieces of advice that pull in different directions: two parts for one place. */
function clashes(list: readonly Advice[]): string[] {
  const places = list.flatMap((x) => {
    const m = kit.partOf(x);
    return m?.type === 'buyFit' && m.slotId !== undefined ? [{ at: `${m.machine} ${m.slotId}`, id: m.id }] : [];
  });
  return places.filter((p) => places.some((q) => q.at === p.at && q.id !== p.id)).map((p) => `two parts for ${p.at}`);
}

const said = (x: Advice): string => `${x.id} | ${x.head} | ${x.why} | ${x.fix?.label ?? '-'} ${x.fix?.price ?? ''}`;

/** All that the player could find wrong at this moment. */
function wrong(a: Ask, list: readonly Advice[]): string[] {
  const bad = list.flatMap((x) => kit.faults(a, x).map((f) => `${said(x)}: ${f}`)),
    ways = list.flatMap(({ fix }) =>
      fix && 'go' in fix.act && fix.act.go.to === 'alert' ? [alertWay(fix.act.go.alert)] : [],
    ),
    part = list.find((x) => x.id === 'part:cpu' && kit.partOf(x)?.id.startsWith('cpu') === true);
  return [
    ...bad,
    ...clashes(list),
    ...others(a),
    ...ways.filter((w) => w === null).map(() => 'the button to an alert does nothing'),
    ...(part && nextIn(a.s)('cpu') !== 'now' ? ['the Jobs window says that he cannot have it'] : []),
  ];
}

const same = (x: Advice, y: Advice): boolean =>
  x.id === y.id && JSON.stringify(x.fix?.act) === JSON.stringify(y.fix?.act);

/** The messages of the "Set up" sheet with the answer that is filled in; the part is bought first when he has none. */
function setUp(h: HostState, go: Extract<Go, { to: 'setup' }>): string[] {
  const bad = go.thing ? [] : kit.post(h, [{ type: 'purchase', id: go.id, machine: go.machine }]),
    { s } = kit.askOf(h),
    invId = s.inventory.findLast((i) => i.spec === go.id)?.id ?? '',
    x = kit.setupOf(s, go.thing ?? { invId }),
    c = x?.choices.find((y) => y.id === x.suggested);
  return x && c
    ? [...bad, ...kit.post(h, [{ type: 'setUp', machine: go.machine, ...kit.askFor(x, c, true) }])]
    : [...bad, 'the sheet has no answer'];
}

/** He can press this one: it sends, or it opens the "Set up" sheet. */
const presses = ({ fix }: Advice): boolean => fix !== null && ('send' in fix.act || fix.act.go.to === 'setup');

function pressed(h: HostState, { fix }: Advice): string[] {
  assert(fix);
  if ('send' in fix.act) {
    return kit.post(h, fix.act.send);
  }
  return fix.act.go.to === 'setup' ? setUp(h, fix.act.go) : [];
}

/** Presses the button: nothing is wrong when the problem goes, or asks for something else now. */
function helps(h: HostState, x: Advice): string[] {
  const refused = pressed(h, x);
  if (refused.length > 0) {
    return refused.map((r) => `${said(x)}: refused, ${r}`);
  }
  for (let t = 0; t < TIME; t += 5) {
    kit.run(h, 5);
    const { s, view } = kit.askOf(h);
    if (s.pendingSwaps.length > 0) {
      kit.post(h, [{ type: 'hurrySwap', machine: view }]);
    }
    if (!kit.adviceOf(h).some((y) => same(x, y))) {
      return [];
    }
  }
  return [`${said(x)}: still there`];
}

/** Follows the adviser for some steps and gives all that is wrong on the way. */
export function walk(g: Game, steps = 8): string[] {
  const h = kit.hostOf(g),
    out: string[] = [];
  for (let i = 0; i < steps; i++) {
    const a = kit.askOf(h),
      list = kit.adviceOf(h),
      next = list.find((x) => presses(x));
    out.push(...wrong(a, list), ...(next ? helps(h, next) : []));
    if (!next) {
      kit.run(h, 60);
    }
  }
  return [...new Set(out)];
}

/** A built PC of this level that has worked for a while. */
export function pc(level: number, money: number): Game {
  const g = new Game({ seed: level, preassembled: true, startLevel: level });
  g.progress.poweredOn = true;
  g.money = money;
  kit.run(kit.hostOf(g), 40);
  return g;
}

/** Presses the button and takes it back at once: what is refused. */
export function undone(g: Game): string[] {
  const h = kit.hostOf(g),
    [x] = kit.adviceOf(h);
  if (x?.fix?.undo === undefined || !('send' in x.fix.act)) {
    return [];
  }
  const { act, undo } = x.fix;
  kit.post(h, act.send);
  kit.run(h, 1);
  const { s, view } = kit.askOf(h);
  return kit.post(h, undoOf({ id: x.id, text: '', undo }, s, view)).map((r) => `${said(x)}: undo refused, ${r}`);
}
