// Worker-side logic without globals or timers, so it can be unit tested: messages, and the time-to-ticks accumulator. `worker.ts` wires it to postMessage and setInterval.

import type { Game } from './game/game';
import type { Business } from './game/business';
import { copyWhole, sellWhole } from '../features/economy/sim/wholeCommands';
import { powerAll } from '../features/site/sim/fleetPower';
import * as roomCommands from '../features/site/sim/siteCommands';
import * as crashReports from './crash';
import { nameMachine } from './game/machineKinds';
import { placePc, placeRack, plugRoom } from './game/site/placeGame';
import type { FromSim, MachineSummary, Snapshot, Speed, ToSim } from './protocol';
import { startGame } from './startGame';

export interface HostState {
  business: Business | null;
  /** The machine in view, or null before a game starts; a game put here brings its business. */
  game: Game | null;
  speed: Speed;
  /** Fractional base ticks owed (elapsed time x speed not yet simulated). */
  owed: number;
  /** A crash report not yet posted (`takeCrash`). */
  crash: crashReports.CrashReport | null;
}

/** Catch-up cap per call. The worker calls every 100 ms, so this is far above what 64x needs (6.4 ticks per call). */
const MAX_TICKS_PER_FRAME = 128;

export function newHost(): HostState {
  return {
    business: null,
    get game() {
      return this.business?.inView ?? null;
    },
    set game(g) {
      this.business = g?.biz ?? null;
    },
    speed: 1,
    owed: 0,
    crash: null,
  };
}

/** The sim threw: pause it, and keep a report of the state it died in for `takeCrash`. A throw while one is waiting is its echo and is dropped. */
export function recordCrash(state: HostState, e: unknown): void {
  state.speed = 0;
  if (state.crash) {
    return;
  }
  try {
    state.crash = crashReports.crashReport(state.business?.running ?? state.game, e);
  } catch {
    state.crash = crashReports.crashReport(null, e);
  }
}

/** The crash message to post, once, or nothing. */
export function takeCrash(state: HostState): FromSim[] {
  const report = state.crash;
  state.crash = null;
  return report ? [{ type: 'crash', report }] : [];
}

/** How a snapshot message is made. */
interface ViewOptions {
  /** It follows a step of so many cycles (`snapshotAfterStep`). */
  cycles?: number;
  /** The short account of a machine, when not every one is made again. */
  account?: (g: Game) => MachineSummary;
  /** The slow parts of the last snapshot, to send them again. */
  slow?: Pick<Snapshot, 'business' | 'rackNet'> | undefined;
}

/** The snapshot message: the machine in view in full, every machine in short. */
export function viewMessage(
  biz: Business,
  { cycles, slow, account = (g) => g.machineSummary() }: ViewOptions = {},
): Extract<FromSim, { type: 'snapshot' }> {
  const g = biz.inView;
  return biz.facts.during(() => ({
    type: 'snapshot',
    snapshot: cycles === undefined ? g.snapshot(slow) : g.snapshotAfterStep(cycles),
    machine: g.id,
    machines: biz.machines.map((m) => account(m)),
  }));
}

/** How many snapshots carry the bytes of the memory after the page asked for them: 2 s of play. */
const MEMORY_VIEWS = 20;
/** The same for the drives of every machine. */
const DRIVE_VIEWS = 20;

type Action = Exclude<ToSim, { type: 'init' }>;
type Handler<M> = (g: Game, msg: M, state: HostState) => FromSim[];

/** Each message by its type. */
type Messages = { [K in Action['type']]: Extract<Action, { type: K }> };

/** What each message does to a started game. */
const HANDLERS: { [K in keyof Messages]: Handler<Messages[K]> } = {
  setSpeed: (g, msg, state) => {
    if (msg.speed === 64 && !g.sandbox) {
      return [{ type: 'error', message: 'setSpeed: 64x is for the sandbox only' }];
    }
    state.speed = msg.speed;
    return [];
  },
  step: (g, msg) => {
    const ran = g.stepCycles(msg.cycles);
    return [viewMessage(g.biz, { cycles: ran })];
  },
  stepTick: (g) => {
    const c0 = g.cycleNow();
    g.advanceBaseTick();
    return [viewMessage(g.biz, { cycles: g.cycleNow() - c0 })];
  },
  stepGpu: (g, msg) => {
    g.stepGpu(msg.slot, msg.cycles);
    return [viewMessage(g.biz)];
  },
  viewCore: (g, msg) => {
    g.setViewCore(msg.core);
    return [viewMessage(g.biz)];
  },
  spawnKey: (g, msg) => refusable(g, 'spawnKey', g.spawnKey(msg.template, msg.scale)),
  clearQueue: (g) => refusable(g, 'clearQueue', g.clearQueue()),
  repairAll: (g) => refusable(g, 'repairAll', g.repairAll()),
  failPart: (g, msg) => refusable(g, 'failPart', g.failPart(msg.deviceId, msg.stage)),
  setReputation: (g, msg) => refusable(g, 'setReputation', g.setReputation(msg.value)),
  setLevel: (g, msg) => refusable(g, 'setLevel', g.setLevel(msg.level)),
  setJobClasses: (g, msg) => refusable(g, 'setJobClasses', g.setJobClasses(msg.off)),
  setJobKinds: (g, msg) => refusable(g, 'setJobKinds', g.setJobKinds(msg.off)),
  purchase: (g, msg) => refusable(g, `purchase ${msg.id}`, g.purchase(msg.id, msg.n)),
  sell: (g, msg) => refusable(g, 'sell', g.sell(msg.invId, msg.more)),
  sellWhole: (g, msg) => refusable(g, 'sellWhole', sellWhole(g, msg)),
  undoDeal: (g) => refusable(g, 'undoDeal', g.undoDeal()),
  cancelSwap: (g, msg) => refusable(g, 'cancelSwap', g.cancelSwap(msg.invId)),
  hurrySwap: (g) => refusable(g, 'hurrySwap', g.hurrySwap()),
  setCpuClock: (g, msg) => refusable(g, 'setCpuClock', g.setCpuClock(msg.clock)),
  setRamClock: (g, msg) => refusable(g, 'setRamClock', g.setRamClock(msg.deviceId, msg.clock)),
  install: (g, msg) => refusable(g, 'install', g.swapInstall(msg.invId, msg.slotId)),
  fitParts: (g, msg) => refusable(g, 'install', g.fitParts(msg.parts)),
  buyFit: (g, msg) => refusable(g, 'buyFit', g.buyFit(msg)),
  takeOut: (g, msg) => refusable(g, 'takeOut', g.takeOut(msg.slotId)),
  uninstall: (g, msg) => refusable(g, 'uninstall', g.uninstall(msg.deviceId, msg.confirm)),
  connectCable: (g, msg) => refusable(g, 'connectCable', g.connectCable(msg.cable, msg.port)),
  disconnectCable: (g, msg) => refusable(g, 'disconnectCable', g.disconnectCable(msg.cable, msg.off)),
  powerButton: (g) => refusable(g, 'powerButton', g.powerButton()),
  plugKey: (g, msg) => refusable(g, 'plugKey', g.plugAndBoot(msg.keyId)),
  ejectKey: (g) => refusable(g, 'ejectKey', g.ejectKey()),
  declineKey: (g, msg) => refusable(g, 'declineKey', g.declineKey(msg.keyId)),
  declineJob: (g, msg) => refusable(g, 'declineJob', g.declineJob(msg.id)),
  uninstallOs: (g, msg) => refusable(g, 'uninstallOs', g.uninstallOs(msg.confirm)),
  formatDrive: (g, msg) => refusable(g, 'formatDrive', g.formatDrive(msg.deviceId, msg.confirm)),
  makeDriveSet: (g, msg) => refusable(g, 'makeDriveSet', g.makeDriveSet(msg)),
  dropDriveSet: (g, msg) => refusable(g, 'dropDriveSet', g.dropDriveSet(msg.id, msg.confirm)),
  setSpareBay: (g, msg) => refusable(g, 'setSpareBay', g.setSpareBay(msg.bay, msg.on)),
  setSpoolSlots: (g, msg) => refusable(g, 'setSpoolSlots', g.setSpoolSlots(msg.slots)),
  setDataReserve: (g, msg) => refusable(g, 'setDataReserve', g.setDataReserve(msg.deviceId, msg.blocks)),
  setSpoolAlloc: (g, msg) => refusable(g, 'setSpoolAlloc', g.setSpoolAlloc(msg.deviceId, msg.slots)),
  setSpoolDrive: (g, msg) => refusable(g, 'setSpoolDrive', g.setSpoolDrive(msg.deviceId, msg.on)),
  acceptContract: (g, msg) => refusable(g, 'acceptContract', g.acceptContract(msg.offerId, msg.deviceId)),
  ignoreContract: (g, msg) => refusable(g, 'ignoreContract', g.ignoreContract(msg.offerId)),
  moveContract: (g, msg) => refusable(g, 'moveContract', g.moveContract(msg.id, msg.deviceId)),
  cancelMove: (g, msg) => refusable(g, 'cancelMove', g.cancelMove(msg.id)),
  setAcceptRule: (g, msg) => refusable(g, 'setAcceptRule', g.setAcceptRule(msg.rule, msg)),
  showDrives: (g) => {
    const first = g.biz.driveViews === 0;
    g.biz.driveViews = DRIVE_VIEWS;
    return first ? [viewMessage(g.biz)] : [];
  },
  acceptOrder: (g, msg) => refusable(g, 'acceptOrder', g.acceptOrder(msg.id)),
  stopOrder: (g) => refusable(g, 'stopOrder', g.stopOrder()),
  setPrice: (g, msg) => refusable(g, 'setPrice', g.setPrice(msg.client, msg.price)),
  promote: (g, msg) => refusable(g, 'promote', g.promote({ type: msg.client, budget: msg.budget, length: msg.length })),
  stopPromotion: (g, msg) => refusable(g, 'stopPromotion', g.stopPromotion(msg.id)),
  placePc: (g, msg) => refusable(g, 'placePc', placePc(g, msg.place)),
  plugRoom: (g) => refusable(g, 'plugRoom', plugRoom(g)),
  placeRack: (g, msg) => refusable(g, 'placeRack', placeRack(g.biz, msg.rack, msg.place)),
  rackAdd: (g, msg) => refusable(g, 'rackAdd', g.rackAdd(msg.kind, { rack: msg.rack, unit: msg.unit })),
  rackMove: (g, msg) => refusable(g, 'rackMove', g.rackMove(msg.id, { rack: msg.rack, unit: msg.unit })),
  rackRemove: (g, msg) => refusable(g, 'rackRemove', g.rackRemove(msg.id)),
  setSharing: (g, msg) => refusable(g, 'setSharing', g.setSharing(msg.on, msg.balancer)),
  applySplit: (g) => refusable(g, 'applySplit', g.applySplit()),
  setPort: (g, msg) => refusable(g, 'setPort', g.setPort(msg.client)),
  setGroup: (g, msg) => refusable(g, 'setGroup', g.setGroup(msg.client, msg.machines)),
  installBalancer: (g) => refusable(g, 'installBalancer', g.installBalancer()),
  removeBalancer: (g) => refusable(g, 'removeBalancer', g.removeBalancer()),
  switchBalancer: (g, msg) => refusable(g, 'switchBalancer', g.switchBalancer(msg.on)),
  setDrain: (g, msg) => refusable(g, 'setDrain', g.setDrain(msg.on)),
  setBalancing: (g, msg) => refusable(g, 'setBalancing', g.setBalancing(msg.how)),
  buyUplink: (g, msg) => refusable(g, 'buyUplink', g.buyUplink(msg.id, msg.part)),
  remote: (g, msg) => refusable(g, 'remote', g.remote(msg.act)),
  setBreaker: (g, msg) => refusable(g, 'setBreaker', roomCommands.setBreaker(g.biz, msg.circuit, msg.on)),
  setFeed: (g, msg) =>
    refusable(g, 'setFeed', roomCommands.setFeed(g.biz, { machine: g.id, supply: msg.supply, outlet: msg.outlet })),
  setBatteryCircuit: (g, msg) =>
    refusable(g, 'setBatteryCircuit', roomCommands.setBatteryCircuit(g.biz, msg.rack, msg.circuit)),
  setAirCon: (g, msg) => refusable(g, 'setAirCon', roomCommands.setAirCon(g.biz, msg)),
  powerCycle: (g) => {
    g.powerCycle();
    return [viewMessage(g.biz)];
  },
  focus: (g) => {
    g.biz.focus = g.id;
    g.pacer.show();
    return [viewMessage(g.biz)];
  },
  readMachine: (g) => [{ type: 'machine', machine: g.id, snapshot: g.snapshot() }],
  nameMachine: (g, msg) => refusable(g, 'nameMachine', nameMachine(g, msg.name)),
  copyMachine: (g) => refusable(g, 'copyMachine', copyWhole(g)),
  powerAll: (g, msg) => refusable(g, 'powerAll', powerAll(g.biz, msg.on)),
  requestSave: (g) => [{ type: 'saved', save: g.toSave() }],
  showMemory: (g) => {
    const first = g.biz.memoryViews === 0;
    g.biz.memoryViews = MEMORY_VIEWS;
    return first ? [viewMessage(g.biz)] : [];
  },
};

/** Runs the handler of `type`; the type parameter ties the handler to its message. */
function dispatch<K extends keyof Messages>(
  type: K,
  msg: Messages[K],
  { g, state }: { g: Game; state: HostState },
): FromSim[] {
  return HANDLERS[type](g, msg, state);
}

/** Apply one message; returns the replies to post. Never throws; a throw inside the sim also pauses it and adds a `crash` reply. */
export function handleMessage(state: HostState, msg: ToSim): FromSim[] {
  try {
    if (msg.type === 'init') {
      state.business = startGame(msg).biz;
      state.business.memoryViews = 0;
      state.business.driveViews = 0;
      state.owed = 0;
      state.speed = 1;
      return [{ type: 'ready' }, viewMessage(state.business)];
    }
    if (!state.business) {
      return [{ type: 'error', message: `${msg.type}: sim not started` }];
    }
    const g = state.business.machine(msg.machine);
    if (!g) {
      return [{ type: 'error', message: `${msg.type}: no machine ${msg.machine}` }];
    }
    return dispatch(msg.type, msg, { g, state });
  } catch (error) {
    // A refused action returns a reason; a throw after the game started is a bug or a machine fault, so keep the state it died in.
    if (state.business && msg.type !== 'init') {
      recordCrash(state, error);
    }
    return [{ type: 'error', message: error instanceof Error ? error.message : String(error) }, ...takeCrash(state)];
  }
}

/** Reply to a game action: an error message if it was refused, then the new snapshot. */
function refusable(g: Game, what: string, r: { ok: boolean; reason?: string }): FromSim[] {
  const out: FromSim[] = [];
  if (!r.ok) {
    out.push({ type: 'error', message: `${what}: ${r.reason}` });
  }
  out.push(viewMessage(g.biz));
  return out;
}

/** When a call of `advance` stops although more time is owed. `late`: asked after each tick, whether the caller cannot wait any longer. */
interface Limits {
  maxTicks?: number;
  late?: () => boolean;
}

/**
 * Advance by `elapsedMs` of wall time at the current speed (1 base tick per second at 1x). Catches up after a
 * throttled tab but only as far as `limits` go; time beyond that is dropped (offline catch-up is out of scope), so a computer
 * that is too slow for the speed runs the game slower and still answers the player at once.
 * Returns the number of ticks simulated. Deterministic: the sim only sees whole base ticks.
 */
export function advance(state: HostState, elapsedMs: number, limits: Limits = {}): number {
  const g = state.game;
  if (!g || state.speed === 0) {
    return 0;
  }
  state.owed += (Math.max(0, elapsedMs) / 1000) * state.speed;
  const due = Math.floor(state.owed);
  state.owed -= due; // what the limits leave of it is dropped
  const most = Math.min(due, limits.maxTicks ?? MAX_TICKS_PER_FRAME);
  let n = 0;
  try {
    while (n < most && (n === 0 || limits.late?.() !== true)) {
      n++;
      g.advanceBaseTick();
    }
  } catch (error) {
    recordCrash(state, error); // paused now: the worker posts the report instead of throwing again every 100 ms
  }
  return n;
}
