// The player's business: the money, the clients, the shelf and the room, shared by every machine. A `Game` is one machine of it and reads these fields
// as its own (`shared.ts`), so a feature file does not care where a field lives. The first machine is the one a one-PC game has always had.

/* oxlint-disable import/max-dependencies -- the shared state gathers one type from each feature */
import type { DexRecord } from '../../features/jobs/sim/jobdex';
import type { JobLogEntry } from '../../features/jobs/sim/joblog';
import { Trade } from '../../features/business/sim/trade';
import type { CameOut, Deal } from '../../features/economy/sim/deals';
import { newAcceptBook } from '../../features/economy/sim/acceptBook';
import * as contractRules from '../../features/economy/sim/contracts';
import * as economyRules from '../../features/economy/sim/economy';
import * as levelTable from '../../features/economy/sim/levels';
import { newOrderBook } from '../../features/economy/sim/orders/book';
import type { RepParts } from '../../features/economy/sim/repCause';
import { shareOf } from '../../features/economy/sim/clientShare';
import { doersOf, partHere } from '../../features/network/sim/doers';
import { takesClients } from '../../features/network/sim/drain';
import { clientTypeOf } from '../../features/network/sim/ports';
import { UsbTray } from '../../features/jobs/sim/work';
import { serverDepth } from '../../features/board/sim/specs';
import { PaceMap } from '../../features/cpu/sim/pace/map';
import { must } from '../../core/sim/must';
import type { Prng } from '../../core/sim/prng';
import { tickBusiness } from './businessTick';
import { Facts } from './facts';
import type { Game } from './game';
import * as gameInternal from './internal';
import { Room } from './room';
import { Site } from './site/site';
import * as saveFormat from './save';
import type { CompletedInfo, GameEvent, GameOptions } from './types';

export class Business {
  readonly cfg: economyRules.EconomyConfig;
  /** Sandbox game: free purchases, the sandbox tools work. */
  readonly sandbox: boolean;
  readonly room: Room;
  /** The racks and what stands in them, the room's power and its air (docs/SERVER_RACK.md, features/site/SITE.md). Saved. */
  readonly site = new Site({
    depthOf: (id) => serverDepth(this.machine(id)?.board.caseTier ?? 0),
    pcAt: (id) => {
      const g = this.machine(id);
      return g?.kind === 'pc' ? g.place : undefined;
    },
    wallCut: () => this.room.powerCut,
  });
  /** The machines, in the order they were bought. Each `Game` adds itself. */
  readonly machines: Game[] = [];
  /** The id of the machine the page shows: only this one sends a full snapshot. */
  focus = 1;
  /** The id of the next machine: an id is never used again. */
  nextMachineId = 2;
  /** The clients' own random stream, from the second machine on. */
  marketRng: Prng | null = null;
  /** A machine out of view runs at a learned pace, without its pipelines (features/cpu/sim/pace); off: every machine runs in full. */
  pacing = true;
  /** What the pipelines have shown of the pace of each kind of job. Not saved: after a load every machine is off. */
  readonly paces = new PaceMap();
  /** What is worked out once while a message to the page is made. */
  readonly facts = new Facts();
  /** The machine that runs its part of a tick now (a crash report names it), or null between ticks. */
  running: Game | null = null;

  /** The power bill (bill.ts): energy already on a bill (Wh), the tick the next one is issued, dollars issued and unpaid (and since when), dollars paid so far, the last bill. */
  billedWh = 0;
  nextBillTick: number | null = null;
  unpaid = 0;
  unpaidSince: number | null = null;
  billPaid = 0;
  lastBill: { tick: number; wh: number; amount: number } | null = null;

  private cash = 0;
  baseTick = 0;
  completed = 0;
  dropped = 0;
  declined = 0;
  expired = 0;
  lastCompleted: CompletedInfo | null = null;
  avgTurnaround: number;
  /** What makes up `avgTurnaround`, by cause (repCause.ts): the reason of a low reputation. Saved. */
  repParts: RepParts = {};

  /** Client base score (campaign only; the sandbox leaves it at 0) and the level derived from it (never decreases). */
  clientBase: number;
  lvl: number;
  /** Base tick each level was first reached (drives the job-class ramp); a level not listed counts as long reached. */
  levelTicks: Record<number, number>;
  leveledUpAt: number | null = null;
  recentUnlocks: levelTable.ItemInfo[] = [];

  /** Sandbox: the rules level (patience, payout, demand, mix) is pinned here instead of following the score. */
  sandboxLevel = gameInternal.SANDBOX_LEVEL;
  /** Sandbox: job classes switched off for the natural arrivals (spawnKey still adds any). Saved (docs/SAVE.md "sandbox"). */
  sandboxOff = new Set<levelTable.JobClassId>();
  /** Sandbox: kinds of job (job dex ids) switched off for the natural arrivals, on top of `sandboxOff`. Saved. */
  sandboxKindsOff = new Set<string>();

  readonly tray: UsbTray<gameInternal.Key>;
  nextKeyId = 1;
  inventory: gameInternal.InvItem[] = [];
  nextInvId = 1;
  /** How many more snapshots carry the bytes of the memory: all, until the worker's host counts them (`showMemory`). Not saved. */
  memoryViews = Infinity;
  /** The last purchase or sale, and what just came out of a machine (deals.ts). Not saved. */
  deal: Deal | null = null;
  dealSeq = 0;
  cameOut: CameOut | null = null;

  /** Cloud-storage contracts (cloud.ts): the open offers, the accepted ones, the next id (offers and contracts share it) and the stream that rolls offers. Saved. */
  contractOffers: contractRules.ContractOffer[] = [];
  contracts: contractRules.Contract[] = [];
  nextContractId = 1;
  contractRng: ReturnType<typeof contractRules.newContractRng>;
  /** What the copies of client data take of each cable, uplink and the router in this tick, Mbit/s, by hop (`cloudMove.ts`). Not saved. */
  copies = new Map<string, number>();
  /** How many more snapshots carry the drives of every machine (`showDrives`), as `memoryViews`. Not saved. */
  driveViews = Infinity;
  /** The rules that accept offers for the player, and what they did (`acceptRules.ts`). Saved once one was set. */
  accept = newAcceptBook();
  /** Client orders (docs/MID_GAME.md): the one that runs and the last that ended. Saved once the player has taken one. */
  orders = newOrderBook();

  /** The market, the campaigns and the accounts, with their own random stream (features/business/BUSINESS.md). Saved. */
  readonly trade: Trade;

  progress: saveFormat.Progress = saveFormat.newProgress();
  /** Base tick of the first real power-on (the client patience schedule runs from here), or null before it. */
  firstBootTick: number | null = null;
  log: GameEvent[] = [];
  /** The job log: the last jobs that ended, oldest first (docs/JOBS.md "The log"). */
  jobLog: JobLogEntry[] = [];
  /** The job almanac's record per kind of job (docs/JOBS.md). */
  dex: Record<string, DexRecord> = {};

  constructor(opts: Pick<GameOptions, 'seed' | 'economy' | 'sandbox' | 'startLevel'>) {
    this.contractRng = contractRules.newContractRng(opts.seed >>> 0);
    this.trade = new Trade(opts.seed >>> 0);
    this.cfg = { ...economyRules.ECONOMY, ...opts.economy };
    this.sandbox = Boolean(opts.sandbox);
    this.room = new Room(this.cfg.queueCap);
    this.tray = new UsbTray<gameInternal.Key>(this.cfg.queueCap);
    const start = Math.min(levelTable.MAX_LEVEL, Math.max(1, Math.round(opts.startLevel ?? 1)));
    this.lvl = this.sandbox ? 1 : start;
    this.clientBase = this.sandbox ? 0 : must(levelTable.LEVELS[start - 1], 'start level').threshold;
    this.levelTicks = this.sandbox || start > 1 ? {} : { 1: 0 };
    this.avgTurnaround = this.cfg.targetTurnaround * levelTable.patienceMul(this.level); // the clients start out content: reputation 1
    this.money = this.sandbox ? economyRules.SANDBOX_MONEY : this.cfg.startMoney;
  }

  /** The player's money, always to the cent. */
  get money(): number {
    return this.cash;
  }

  set money(dollars: number) {
    this.cash = economyRules.cents(dollars);
  }

  /** The machine the player started with: a one-PC game is this one. */
  get first(): Game {
    return must(this.machines[0], 'a machine');
  }

  /** The machine with this id (the first one without an id), or undefined. */
  machine(id = 1): Game | undefined {
    return this.machines.find((g) => g.id === id);
  }

  /** The machine that gets the network jobs of this class: the router's port table decides, and a port nobody set goes to the first machine. */
  serverFor(cls: string): Game {
    return this.machine(this.room.ports[clientTypeOf(cls)]) ?? this.first;
  }

  /** The machines that the player has for the jobs of this class: all that can while the router shares; else the one of the port table, or the group that shares them. */
  routeFor(cls: string): readonly Game[] {
    if (this.room.sharing === 'on') {
      return doersOf(this, cls);
    }
    const { [clientTypeOf(cls)]: ids } = this.room.groups;
    return ids ? this.machines.filter((g) => ids.includes(g.id)) : [this.serverFor(cls)];
  }

  /** The machines that get the jobs of this class now. One that takes no clients (`drain.ts`) is left out: another one of its group takes its share, else any that can. */
  serversFor(cls: string): readonly Game[] {
    const route = this.routeFor(cls),
      open = route.filter((g) => takesClients(g));
    if (open.length > 0) {
      return open.length === route.length ? route : open;
    }
    const others = doersOf(this, cls).filter((g) => takesClients(g));
    return others.length > 0 ? others : route;
  }

  /** The clients of this class that the machines beside the first one bring, counted in PCs (`shareOf`): those that take its jobs, are on the network, and only for the part of
   * the jobs that they can run. */
  ownShares(cls: string): number {
    return this.serversFor(cls)
      .filter((g) => g !== this.first && g.linkUsable && takesClients(g))
      .reduce((sum, g) => sum + shareOf(g, cls) * partHere(g, cls), 0);
  }

  /** The machine the page shows. */
  get inView(): Game {
    return this.machine(this.focus) ?? this.first;
  }

  /** The random stream of the clients: when they come, what they send. One PC shares the machine's own. */
  get clientRng(): Prng {
    return this.marketRng ?? this.first.machine.prng;
  }

  advanceBaseTick(): void {
    tickBusiness(this);
  }

  /** The player level (campaign) or the pinned rules level (sandbox). */
  get level(): number {
    return this.sandbox ? this.sandboxLevel : this.lvl;
  }
}
