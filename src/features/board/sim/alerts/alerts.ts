// What is wrong with a machine, as one list. The game (its tag, its lists, its marks) and Build my PC (its pill, its panel, its marks) show this list, from a
// snapshot of their machine: the same machine has the same alerts, in the same words, in both. What only one of them knows is an input (`shown`), not a rule.
//   setup.ts   what is not fitted or not plugged, and what burnt out
//   supply.ts  what the part tables say (`checkCompat`)
//   memory.ts  an old stick that slows the others
//   jack.ts    a network card with no cable in it
//   heat.ts    the heat at full load, and the heat now
//   run.ts     the supply, the drives, the OS and the link of a machine that runs
//   serverRun.ts  the parts of a server that wear out, and its drive sets
import type { Snapshot } from '@/worker/game/types';
import type { Shown } from '../buildspecs';
import { fanPowerOf } from '../fanpower';
import { atServer, boardOf, cablesNow } from './facts';
import { heatAlerts, heatNow } from './heat';
import { memoryAlerts } from './memory';
import { runAlerts, stopAlert } from './run';
import { bootAlerts, burntAlerts, cableAlerts } from './setup';
import { supplyAlerts } from './supply';
import type { Alert } from './types';

export type { Alert } from './types';

const NONE: readonly Alert[] = [];
const PC = /\bPC\b/gu;

/** What the setup of the machine says, whatever it does now. */
function setupAlerts(s: Snapshot): Alert[] {
  const board = boardOf(s),
    cables = cablesNow(s),
    supply = supplyAlerts(board),
    boot = bootAlerts(board, cables),
    // (with no cooler, or a loop that stands still, the CPU would burn out: the alert of the cooler says why, and the PC does not start)
    uncooled = boot.some((a) => a.id === 'pump-out' || a.id === 'no-cooler');
  return [
    ...boot,
    ...burntAlerts(board),
    ...supply,
    ...memoryAlerts(board),
    ...cableAlerts(board, cables, s.net.router !== null),
    ...(uncooled ? [] : heatAlerts(board, fanPowerOf(board, cables), new Set(supply.map((a) => a.id)))),
  ];
}

/** How a part died, in its key. */
const deadKey = (d: Snapshot['devices'][number]): string => {
  const how = d.worn === undefined ? 'x' : 'w';
  return d.burnt ? how : '';
};

/** All that `setupAlerts` reads, in one string: the parts, their clocks, what burnt and what is plugged. */
const keyOf = (s: Snapshot): string =>
  [
    s.boardTier,
    s.caseTier,
    s.board.burnt,
    s.net.router !== null,
    ...s.devices.map((d) => `${d.id} ${d.spec} ${d.slot} ${d.requestedClock ?? ''} ${deadKey(d)}`),
    ...s.cables.map((c) => `${c.id}${c.connected ? '+' : '-'}`),
  ].join('|');

/** The last setups and their alerts: the heat takes some milliseconds, and a snapshot comes many times a second. (More than one: the game and Build my PC, an undo.) */
const KEEP = 4;
const kept = new Map<string, readonly Alert[]>();

function setupOf(s: Snapshot): readonly Alert[] {
  const key = keyOf(s);
  let list = kept.get(key);
  if (!list) {
    list = setupAlerts(s);
    for (const old of [...kept.keys()].slice(0, Math.max(0, kept.size + 1 - KEEP))) {
      kept.delete(old);
    }
    kept.set(key, list);
  }
  return list;
}

/** Alerts that are one trouble: at one place, the heat now and at full load, or the supply as it is and as it will be. */
const troubleOf = (a: Alert): string | null => {
  if (a.id === 'psu-trip' || a.id === 'psu-tripped' || a.id === 'psu-brownout') {
    return 'supply';
  }
  if (a.id === 'burnt' || a.id === 'set-degraded') {
    return `dead ${a.at ?? ''}`; // (a dead drive of a set: the set's alert says more)
  }
  return a.id.includes('hot-') ? `heat ${a.at ?? ''}` : null;
};

/** The setup's alerts and the run's: of one trouble the worse, and what happens now before what will happen. */
function joined(setup: readonly Alert[], run: readonly Alert[]): Alert[] {
  const drop = new Set<Alert>();
  for (const live of run) {
    const trouble = troubleOf(live),
      said = trouble === null ? undefined : setup.find((a) => troubleOf(a) === trouble);
    if (said) {
      drop.add(said.level === 'bad' && live.level === 'warn' ? live : said);
    }
  }
  return [...setup, ...run].filter((a) => !drop.has(a));
}

/** The rules for both kinds of machine say "the PC": a server is one of its own kind. */
const serverWords = (a: Alert): Alert => ({
  ...a,
  title: a.title.replaceAll(PC, 'server'),
  text: a.text.replaceAll(PC, 'server'),
  fix: a.fix.replaceAll(PC, 'server'),
});

const badFirst = (list: readonly Alert[]): Alert[] => [
  ...list.filter((a) => a.level === 'bad'),
  ...list.filter((a) => a.level === 'warn'),
];

/**
 * Everything wrong with the machine of this snapshot, the bad ones first. `shown`: with a bare case or an empty stage (Build my PC) there is no machine to judge.
 */
export function machineAlerts(s: Snapshot, shown: Shown = 'machine'): readonly Alert[] {
  if (shown !== 'machine') {
    return NONE;
  }
  const setup = setupOf(s),
    run = [...heatNow(s), ...runAlerts(s)],
    all = joined(setup, run);
  const stop = all.some((a) => a.level === 'bad') ? null : stopAlert(s);
  const list = badFirst(stop ? [stop, ...all] : all);
  return atServer(s) ? list.map((a) => serverWords(a)) : list;
}

/**
 * The list for a player who builds the first PC with the tutorial: of the parts and cables that are not in yet only the first one, as the tutorial has not come to
 * the others.
 */
export const firstStepOnly = (list: readonly Alert[]): Alert[] => {
  const first = list.find((a) => a.unfinished);
  return list.filter((a) => !a.unfinished || a === first);
};
