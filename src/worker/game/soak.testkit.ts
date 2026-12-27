// A long run of a business with several machines, and the rules it must keep on every tick (not a test file).

import { must } from '../../core/sim/must';
import { LEVELS } from '../../features/economy/sim/levels';
import { NET } from '../../features/network/sim';
import { lineTransfers } from '../../features/network/sim/line';
import type { ClientType } from '../../features/network/sim/ports';
import { fleetRig } from './fleet.testkit';
import { Game } from './game';
import type { MachineKind } from './types';

/** The player's level: clients of several types come. */
const LEVEL = 6;

/** Megabits that the frames of one tick carried, both ways of the cable. */
interface Moved {
  rx: number;
  tx: number;
}

const framesOf = (g: Game): Moved => ({ ...g.netFrames });
const megabits = (frames: number): number => (frames * NET.frameBytes * 8) / 1e6;

/** The jobs a machine holds, wherever they are in it. */
const jobsIn = (g: Game): number[] =>
  [...(g.plugged ? [g.plugged] : []), ...g.downloads.map((t) => t.key), ...g.rx, ...g.spool].map((k) => k.id);

/**
 * A download that had given its client slot back (all its segments were out) and sends one again, because the wire lost it. It does not wait for a free slot, so
 * for that moment there can be one transfer more than the slots: with one PC too, since the transport came.
 */
const resends = ({ flow, segs = 0 }: Game['downloads'][number]): boolean =>
  flow?.sending === true && flow.stats.sent - flow.stats.resent >= segs;

/** Looks at the business after each tick and writes down every rule it broke. */
class Watch {
  readonly broken = new Set<string>();
  /** The most client slots in use at the end of a tick (without `resends`). */
  slots = 0;
  /** The most of the line's megabits (both ways) that a tick used, as a part of what the line has. */
  line = 0;
  /** Ticks in which two machines or more had bytes on the line. */
  together = 0;
  private readonly delivered = new Set<number>();
  private readonly before = new Map<Game, Moved>();

  /** Starts to watch these machines (again after a load: the machines are new, the jobs already delivered are not). */
  follow(first: Game): void {
    for (const g of first.biz.machines) {
      const deliver = g.deliver.bind(g);
      g.deliver = (key, how) => {
        if (this.delivered.has(key.id)) {
          this.broken.add(`job ${key.id} was delivered twice`);
        }
        this.delivered.add(key.id);
        return deliver(key, how);
      };
      this.before.set(g, framesOf(g));
    }
  }

  look(first: Game): void {
    this.lookAtJobs(first);
    this.lookAtLine(first);
  }

  private lookAtJobs(first: Game): void {
    const { machines, tray, room } = first.biz;
    const waiting = [...tray.waiting(), ...room.offersQ.waiting()].map((k) => k.id);
    const ids = [...waiting, ...machines.flatMap((g) => jobsIn(g))];
    if (new Set(ids).size !== ids.length) {
      this.broken.add('a job is in two places');
    }
    if (ids.some((id) => this.delivered.has(id))) {
      this.broken.add('a delivered job came back');
    }
  }

  private lookAtLine(first: Game): void {
    const { machines } = first.biz;
    const used = { rx: 0, tx: 0 };
    let busy = 0;
    for (const g of machines) {
      const now = framesOf(g);
      const was = this.before.get(g) ?? now;
      used.rx += now.rx - was.rx;
      used.tx += now.tx - was.tx;
      busy += now.rx > was.rx || now.tx > was.tx ? 1 : 0;
      this.before.set(g, now);
    }
    this.together += busy > 1 ? 1 : 0;
    const { router, isp } = must(
      machines.find((g) => g.link.router !== null),
      'a machine with a router',
    ).link;
    const down = Math.min(must(router, 'the router').mbps, must(isp, 'the plan').downMbps);
    const up = Math.min(must(router, 'the router').mbps, must(isp, 'the plan').upMbps);
    // the frames one way are the data of that way and the acknowledgements of the other
    this.line = Math.max(
      this.line,
      megabits(used.rx) / (down + up / NET.ackEvery),
      megabits(used.tx) / (up + down / NET.ackEvery),
    );
    this.slots = Math.max(
      this.slots,
      lineTransfers(first) - machines.flatMap((g) => g.downloads).filter((t) => resends(t)).length,
    );
  }

  get jobs(): number {
    return this.delivered.size;
  }
}

/** Through JSON, as the app stores it. */
function reload(g: Game): Game {
  const text = JSON.stringify(g.toSave());
  // oxlint-disable-next-line unicorn/prefer-structured-clone -- the app stores a save as JSON: structuredClone keeps what JSON drops
  const back = Game.fromSave(JSON.parse(text), { ...g.cfg });
  for (const m of back.biz.machines) {
    m.powerButton();
  }
  return back;
}

/** What goes wrong on the way: a machine loses its power, another its cable, and the player changes a port. */
function mishaps(first: Game, t: number, ticks: number): void {
  const last = must(first.biz.machines.at(-1), 'a machine');
  const at = (part: number): boolean => t === Math.floor(ticks * part);
  if (at(0.2) || at(0.23)) {
    last.powerButton();
  }
  if (at(0.3)) {
    first.disconnectCable('lan');
  }
  if (at(0.35)) {
    first.connectCable('lan');
  }
  if (at(0.7)) {
    last.setPort('everyday');
  }
}

export interface SoakResult {
  broken: string[];
  slots: number;
  line: number;
  together: number;
  jobs: number;
  /** Jobs delivered by each machine since the load in the middle. */
  each: number[];
  /** The save at the end. */
  save: string;
}

export interface SoakOptions {
  more: readonly MachineKind[];
  /** Which machine (by its place in the list) each type of client goes to. */
  ports: Partial<Record<ClientType, number>>;
  seed: number;
  ticks: number;
}

/** Runs a fleet with clients at the door for so many ticks, with a save and a load in the middle. */
export function soak({ more, ports, seed, ticks }: SoakOptions): SoakResult {
  const fleet = fleetRig(more, { seed, isp: 'isp2', router: 'router2' });
  let g = must(fleet[0], 'a machine');
  g.biz.lvl = LEVEL;
  g.biz.clientBase = must(LEVELS[LEVEL - 1], 'the level').threshold; // a load works the level out from it
  g.cfg.baseDemandPerTick = 0.08;
  for (const [type, place] of Object.entries(ports)) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the keys of the record are the types of client
    must(g.biz.machines[place], 'the machine of a port').setPort(type as ClientType);
  }
  const watch = new Watch();
  watch.follow(g);
  for (let t = 0; t < ticks; t++) {
    mishaps(g, t, ticks);
    if (t === Math.floor(ticks / 2)) {
      g = reload(g);
      watch.follow(g);
    }
    g.advanceBaseTick();
    watch.look(g);
  }
  return {
    broken: [...watch.broken],
    slots: watch.slots,
    line: watch.line,
    together: watch.together,
    jobs: watch.jobs,
    each: g.biz.machines.map((m) => m.netCount.delivered),
    save: JSON.stringify(g.toSave()),
  };
}
