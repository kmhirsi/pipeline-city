// A machine that is not in view, in plain words. The page has its short account only (`MachineSummary`), not its snapshot: the tag of the machine in
// view says more (`logicStatus.ts`).
import { pcOf } from '../../app/pcId';
import type { MachineSummary, MachineWarning } from '../../worker/game/typesFleet';
import * as words from './logicPlain';

const { plain } = words;

const STOPPED: ReadonlySet<MachineWarning['kind']> = new Set(['post', 'fault']);

const why = (m: MachineSummary): string | null => m.warnings.find((w) => STOPPED.has(w.kind))?.text ?? null;

const noPower = (m: MachineSummary): boolean => m.warnings.some((w) => w.kind === 'power');

const running = (): words.Plain => plain('Running', 'ok', null);

/** The word of each phase; `Plain.ring` stays empty where the short account does not say how far it has come. */
const PHASE_WORD: Record<MachineSummary['phase'], (m: MachineSummary) => words.Plain> = {
  off: (m) => (noPower(m) ? plain('No power', 'bad', 0) : plain('Off', 'idle', 0)),
  posting: () => plain('Starting', 'busy', null),
  mounting: () => plain('Checking the drives', 'busy', null),
  'booting-os': () => plain('Starting the OS', 'busy', null),
  'waiting-for-key': () => plain('Waiting for a key', 'warn'),
  'idle-os': () => plain('Waiting for a job', 'warn'),
  'done-remove-key': () => plain('Remove the key', 'warn'),
  halted: () => plain('Stopped', 'warn'),
  error: (m) => plain(words.asWord(why(m)), 'bad'),
  loading: running,
  running,
  writing: running,
  ingesting: running,
  'running-os': running,
  flashing: running,
};

/** A machine on the network that takes no new clients: what it still does, or that it is empty. Null for any other one. */
export function drainWord(m: MachineSummary): words.Plain | null {
  if (m.drain === undefined || m.offline !== null) {
    return null;
  }
  const { left } = m.drain;
  return left === 0
    ? plain('Empty: safe to switch off', 'ok')
    : plain(`Finishing ${left} ${left === 1 ? 'job' : 'jobs'}`, 'busy', null);
}

export const machineWord = (m: MachineSummary): words.Plain => drainWord(m) ?? PHASE_WORD[m.phase](m);

/** The tooltip of the case of a machine that is not in view: its name, and its state with what a click does. */
export function describeOther(
  id: string,
  machines: readonly MachineSummary[],
): { title: string; plain: string } | null {
  const m = machines.find((x) => x.id === pcOf(id));
  return m ? { title: m.name, plain: `${machineWord(m).word}: click to go to it` } : null;
}

/** What went wrong on a machine since the last look, once. */
export interface Trouble {
  machine: number;
  name: string;
  warning: MachineWarning;
}

const keyOf = (id: number, w: MachineWarning): string => `${id}:${w.kind}`;

const NOT_UP: ReadonlySet<MachineSummary['phase']> = new Set(['off', 'posting', 'mounting', 'booting-os']);

/** Heat and long waits come and go each second, and a machine that is off or starts has no link yet: the plate counts these, no notice.
    What the room does to every machine at once has one notice of its own (`site/ui/roomAlerts.ts`). */
const quiet = (m: MachineSummary, w: MachineWarning): boolean =>
  ['hot', 'circuit', 'room', 'wait'].includes(w.kind) || (w.kind === 'link' && NOT_UP.has(m.phase));

/** What is really wrong on a machine now. */
export const loudWarnings = (m: MachineSummary): MachineWarning[] => m.warnings.filter((w) => !quiet(m, w));

/** The troubles of every machine now, by machine and kind. The quiet ones are left out: such a one speaks once it is a real trouble. */
export const troubleKeys = (machines: readonly MachineSummary[]): Set<string> =>
  new Set(machines.flatMap((m) => loudWarnings(m).map((w) => keyOf(m.id, w))));

/** One trouble for the machines that say the same at once (a breaker went off): "Server 1 and 19 more". */
const asOne = (all: readonly Trouble[]): Trouble[] =>
  [...Map.groupBy(all, (t) => t.warning.text).values()].flatMap(([first, ...more]) => {
    if (first === undefined || more.length === 0) {
      return first ?? [];
    }
    const { machine, name, warning } = first;
    return { machine, name: `${name} and ${more.length} more`, warning };
  });

/** The troubles that are new since `before`, on the machines that are not in view: the one in view shows its own. */
export const newTroubles = (
  before: ReadonlySet<string>,
  machines: readonly MachineSummary[],
  inView: number,
): Trouble[] =>
  asOne(
    machines
      .filter((m) => m.id !== inView)
      .flatMap((m) =>
        loudWarnings(m)
          .filter((w) => !before.has(keyOf(m.id, w)))
          .map((warning) => ({ machine: m.id, name: m.name, warning })),
      ),
  );
