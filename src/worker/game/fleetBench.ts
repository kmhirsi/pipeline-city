// What a tick costs, for one PC and for a business of several machines. Not a test: `npm run bench:fleet` (tools/bench-fleet.mjs) builds this file as the
// game's worker is built and runs it. Each row is a business of so many machines, warmed up until its OSes are up, then timed for some seconds:
//   idle  no client comes: the machines wait
//   busy  the tray and the offers never run dry: every machine has work, of every class that its level knows
// A server needs no rack here: with none it hangs on the room circuit. The row with racks is the fullest room (docs/ROOM_PLACES.md): every place is taken, and
// `boundless` gives what no flat has, so that all of it runs.

import { must } from '../../core/sim/must';
import { AMBIENT_C, fanSlots, specList } from '../../features/board/sim';
import { jobClass } from '../../features/economy/sim/levels';
import { Operator } from '../../features/economy/sim/operator';
import { CLIENT_PORTS } from '../../features/network/sim/ports';
import { ROUTER_SPECS } from '../../features/network/sim/specs';
import { CIRCUITS } from '../../features/site/sim/circuits';
import { viewMessage } from '../host';
import { Game } from './game';
import * as bench from './fleetBenchRows';

/** The work a busy tray holds, one of each in turn. */
const WORK: Readonly<Record<number, readonly string[]>> = {
  1: ['cli'],
  7: ['cli', 'maths', 'scan', 'db'],
  14: ['hpc', 'scan', 'db', 'gpu', 'maths', 'npu', 'hpc', 'secure'],
};

/** With servers there are more clients, on the network most of all. */
const SERVED: readonly string[] = [
  'maths',
  'scan',
  'db',
  'gpu',
  'maths',
  'web',
  'scan',
  'db',
  'maths',
  'secure',
  'cli',
  'web',
];

function put(g: Game, id: string, slot?: string): void {
  const bought = g.purchase(id);
  const r = bought.ok && bought.invId !== '' ? g.install(bought.invId, slot) : bought;
  if (!r.ok) {
    throw new Error(`${g.name}: ${id}: ${r.reason}`);
  }
}

/** Fits a machine that is off with the parts of a rig and switches it on. */
function fit(g: Game, rig: bench.Rig): void {
  if (g.powered) {
    g.powerButton();
  }
  if (rig.chassis !== undefined) {
    for (const part of rig.parts) {
      const [id, slot] = part.split('@');
      put(g, must(id, 'a part'), slot);
    }
  }
  if (rig.board > 0) {
    for (const d of g.board.devices.filter((x) => x.spec === 'ram0' || x.spec === 'fan92')) {
      g.uninstall(d.id);
    }
    put(g, `case${rig.board}`);
    put(g, `board${rig.board}`);
    for (const id of rig.parts) {
      put(g, id, id.startsWith('rad') ? 'rad-top' : undefined);
    }
    for (const s of fanSlots(g.board).filter((x) => !g.board.devices.some((d) => d.slot === x.id))) {
      const fan = specList.findLast((f) => f.kind === 'fan' && f.size === s.size);
      put(g, must(fan, 'a fan').id, s.id);
    }
  }
  for (const c of g.missingCables()) {
    g.connectCable(c);
  }
  if (rig.room.length > 0 || rig.chassis !== undefined) {
    g.connectCable('lan', g.board.devices.find((d) => d.spec.startsWith('nic'))?.id);
  }
  const on = g.powerButton();
  if (!on.ok) {
    throw new Error(`${g.name}: ${on.reason}`);
  }
}

/** Racks with a switch each, and power, air and jacks for all that stands in the room. The numbers of the flat stay changed: this row is the last one. */
function boundless({ biz }: Game, stands: readonly bench.Stand[]): void {
  if (stands.length === 0) {
    return;
  }
  const { racks, power } = biz.site;
  for (const [kind, place] of stands) {
    racks.add({ kind: 'switch' }, { rack: racks.place(kind, place).id });
  }
  power.wallCircuit = true;
  for (const c of CIRCUITS) {
    c.amps = 1000;
  }
  for (const r of ROUTER_SPECS) {
    r.ports = 32;
  }
}

/** One tick. In a room with racks the air stays cool, as no air conditioner of the shop could hold it. */
function tick({ biz }: Game): void {
  biz.advanceBaseTick();
  if (biz.site.racks.stands.size > 0) {
    biz.site.climate.airC = AMBIENT_C;
  }
}

/** The servers share each type of client that they can serve. */
function shareGroups(first: Game): void {
  const servers = first.biz.machines.filter((g) => g.kind === 'server'),
    [host] = servers;
  if (host?.installBalancer().ok !== true) {
    throw new Error('the load balancer needs its machine');
  }
  const types = CLIENT_PORTS.map((p) => p.id).filter((id) => id !== 'compute' && id !== 'secure');
  for (const [k, type] of types.entries()) {
    first.setGroup(
      type,
      servers.filter((_, i) => i % types.length === k).map((g) => g.id),
    );
  }
}

/** Each type of client goes to a machine of its own while there are enough. With servers, a PC takes only what needs its cards or its secure module. */
function sharePorts(first: Game): void {
  const { machines } = first.biz,
    servers = machines.filter((g) => g.kind === 'server'),
    pcs = machines.filter((g) => g.kind === 'pc');
  const n = { pc: 0, server: 0 };
  for (const { id } of CLIENT_PORTS) {
    const kind = servers.length === 0 || id === 'compute' || id === 'secure' ? 'pc' : 'server',
      from = kind === 'pc' ? pcs : servers;
    must(from[n[kind]++ % from.length], 'a machine').setPort(id);
  }
}

const who = (id: number, chassis?: number): Parameters<typeof Game.join>[1] =>
  chassis === undefined ? { id, kind: 'pc', name: `PC ${id}` } : { id, kind: 'server', name: `Server ${id}`, chassis };

/** A business with these machines, all on. */
export function benchFleet(rigs: readonly bench.Rig[], seed = 5, stands: readonly bench.Stand[] = []): Game {
  const [rig] = rigs;
  const { level, room } = must(rig, 'a rig');
  const quiet = { levelGating: false, caseGating: false, baseDemandPerTick: 0, startQueue: [], memoryFlipRate: 0 };
  const economy = stands.length > 0 ? { ...quiet, queueCap: 2 * rigs.length } : quiet;
  const first = new Game({ seed, preassembled: true, startLevel: level, economy });
  first.money = 1e9;
  for (const id of room) {
    put(first, id);
  }
  const { racks } = first.biz.site;
  boundless(first, stands);
  for (const [i, r] of rigs.entries()) {
    const g = i === 0 ? first : Game.join(first.biz, who(i + 1, r.chassis));
    if (g.kind === 'server') {
      racks.list.some((rack) => racks.add({ kind: 'server', machine: g.id }, { rack: rack.id }).ok);
    }
    fit(g, r);
  }
  if (stands.length > 0) {
    first.inventory.length = 0; // each of 73 bots would try each part that is left over, at each tick: seconds
  }
  if (room.length > 0) {
    sharePorts(first);
  }
  return first;
}

/** Keeps the tray and the offers full, and plugs a key wherever a USB port is free. */
export class Crowd {
  private readonly bots: Operator[];
  private n = 0;

  constructor(private readonly first: Game) {
    this.bots = first.biz.machines.map((g) => new Operator(g));
  }

  step(): void {
    const { first } = this;
    first.clientBase = 0; // the level stays
    const work = first.biz.machines.some((g) => g.kind === 'server')
      ? SERVED
      : must(WORK[first.level], 'the work of the level');
    const lists = first.networkLinked ? [true, false] : [false];
    for (const net of lists) {
      const waiting = (net ? first.offersQ : first.tray).waiting().length;
      for (let i = waiting; i < first.cfg.queueCap; i++) {
        const c = must(jobClass(must(work[this.n++ % work.length], 'a class')), 'the class');
        first.enqueue({ template: c.template, scale: c.scale, cls: c.id, pick: true, net });
      }
    }
    this.serve();
  }

  /** The keys that wait go to the machines; no new client comes. */
  serve(): void {
    for (const b of this.bots) {
      b.step();
    }
  }
}

const up = (g: Game): boolean => !g.hasOs() || (g.kernelUp() && g.linkUsable);

/** Runs until every machine is up (and on the network, if it has one), and some more: the first ticks also compile the code. */
export function warm(first: Game, crowd: Crowd | null): void {
  const { machines } = first.biz;
  let t = 0;
  for (; t < 6000 && !machines.every((g) => up(g)); t++) {
    tick(first);
  }
  const down = machines.find((g) => !up(g));
  if (down) {
    throw new Error(`${down.name} did not come up: ${down.currentPhase()}, ${down.link.reason ?? 'link up'}`);
  }
  if (first.biz.site.racks.stands.size > 0) {
    shareGroups(first);
  }
  for (t = 0; t < 300; t++) {
    crowd?.step();
    tick(first);
  }
}

interface Cost {
  tick: number;
  worst: number;
  snap: number;
  /** Cores that run a program, over all machines. */
  cores: number;
  jobs: number;
}

/** The mean cost (ms) of a tick and of a view message over `ms` of work. A worker's call at 64x is 6.4 ticks and one message. */
function measure(first: Game, crowd: Crowd | null, ms: number): Cost {
  const { biz } = first;
  const spent = { tick: 0, snap: 0 };
  const sum = { ticks: 0, snaps: 0, cores: 0, worst: 0 };
  const jobs0 = biz.completed;
  while (spent.tick < ms) {
    crowd?.step();
    const a = performance.now();
    tick(first);
    const b = performance.now();
    spent.tick += b - a;
    sum.worst = Math.max(sum.worst, b - a);
    sum.ticks++;
    sum.cores += biz.machines.reduce((n, g) => n + (g.powered ? g.machine.busyCores() : 0), 0);
    if (sum.ticks % 6 === 0) {
      viewMessage(biz);
      spent.snap += performance.now() - b;
      sum.snaps++;
    }
  }
  return {
    tick: spent.tick / sum.ticks,
    worst: sum.worst,
    snap: spent.snap / Math.max(1, sum.snaps),
    cores: sum.cores / sum.ticks,
    jobs: (biz.completed - jobs0) / sum.ticks,
  };
}

/** Prints one row for each business and load: ms a tick, the share of one core at 16x and 64x (with ten messages a second). `only`: a part of the names to run. */
export function main(only = '', ms = 2500): void {
  const rows = bench.ROWS.filter((r) => r.name.includes(only)).flatMap((r) =>
    ['idle', 'busy'].map((load) => {
      const first = benchFleet(r.rigs, 5, r.racks);
      const crowd = load === 'busy' ? new Crowd(first) : null;
      warm(first, crowd);
      for (let i = 0; i < 50; i++) {
        viewMessage(first.biz); // a big business has few messages in the time of a row: the first ones would only show the compiler
      }
      const c = measure(first, crowd, ms);
      const share = (speed: number): string => `${((speed * c.tick + 10 * c.snap) / 10).toFixed(1)}%`;
      return {
        business: r.name,
        load,
        'ms a tick': Number(c.tick.toFixed(3)),
        'worst ms': Number(c.worst.toFixed(1)),
        'ms a message': Number(c.snap.toFixed(3)),
        'busy cores': Number(c.cores.toFixed(1)),
        'jobs a 1000 ticks': Number((1000 * c.jobs).toFixed(1)),
        'core at 16x': share(16),
        'core at 64x': share(64),
      };
    }),
  );
  // oxlint-disable-next-line eslint/no-console -- the result of the bench
  console.table(rows);
}
