// Headless game loop: one machine (Machine + Board + ThermalModel + PCH) of the player's business (`business.ts`: money, clients, tray, shelf, room).
// Deterministic: all randomness comes from the machine PRNG. No DOM. See src/features/economy/GAME.md and src/features/cpu/ASSEMBLY.md.
//
// The player builds the machine (install parts from the inventory, connect cables) and serves clients one USB key at a
// time. Without an OS: plug a key while the machine is off, press power; after POST the ROM looks at the USB port once,
// loads the key's program, runs it, writes the result back and halts; remove the key to get paid, power off and on for
// the next job. Parts and cables can only change while the machine is off.
//
// This file holds the machine's state (part of it in `gameState.ts`) and constructor; `this.money` and the other shared fields are the business's. The behaviour is split by feature into the files below: each one
// exports plain functions written as `function name(this: Game, ...)`, and every export becomes a method of `Game`
// (mixed into the prototype at the bottom). A feature file therefore imports `Game` as a type only, calls the other
// features through `this`, and never imports another feature file. Add a method by exporting it from the feature it
// belongs to; a helper that is not a method must not be exported.
//
//   parts      install and uninstall, cables, the inventory, clocks, the sandbox's maximum rig
//   serverFeed what a server takes from its rack and room: the power at its supplies, the air at its front
//   serverCare the parts of a server that wear out, one at a time
//   volumes    the drives as the OS sees them: a server's drive sets and spares (driveSets makes them)
//   shop       buying, selling, prices and the level gate
//   sandbox    the sandbox tools
//   machine    power, cold boot, phases, clock rates, the base tick
//   bill       the power bill: the rate on the metered energy, auto-pay, the wall cut for an unpaid bill
//   keys       the USB key's life: plug, eject, pay, decline; the job log and almanac entries
//   clients    arrivals, what the machine can offer a job, reputation, client base, level, patience
//   hardware   drives, GPU / NPU / TPM ports, ECC, MMU, the memory the sticks add up to
//   os         the OS on its drive, the kernel's job table, OS and storage snapshots
//   memory     RAM map and regions, page tracking, bit flips, faults, the health panel
//   network    link state, transfers, the NIC feed into the kernel, the network snapshot
//   cloud      cloud-storage contracts: offers, accept and ignore, the hold, the reads, the end (model in contracts.ts)
//   orders     client orders: a batch or a rush of jobs with a bonus, one at a time
//   business   the market, campaigns, prices and the accounts: hooks to the `Trade` object that the business holds (features/business)
//   snapshot   the snapshot the worker posts every tick
//   persist    the save and its restore
//   summary    the short account of a machine that is not in view
//   rackGame   the racks: buying one, a server or gear, moving it (`site/`, the state is `Business.site`)

/* oxlint-disable import/max-dependencies, eslint/max-lines -- the one place that wires every feature into `Game`; the mix-in list is most of its length */
import * as boardSim from '../../features/board/sim';
import type { Disk } from '../../features/storage/sim/storage';
import { FpuPort } from '../../features/helper/sim/fpu';
import { GpuPort, Machine, NpuPort, StoragePort, TpmPort } from '../../core/sim';
import { Prng } from '../../core/sim/prng';
import { DRIVE_BAYS, GPU_PORTS, IRQ, NPU_PORTS, STORAGE_PORTS } from '../../core/sim/memmap';
import { Nic } from '../../features/network/sim/nic';
import { Business } from './business';
import { GameState } from './gameState';
import * as pchChip from '../../features/board/sim/pch';
import * as bill from '../../features/economy/sim/bill';
import * as businessGame from '../../features/business/sim/businessGame';
import * as clients from '../../features/economy/sim/clients';
import type * as economyRules from '../../features/economy/sim/economy';
import * as hardware from '../../features/board/sim/game/hardware';
import * as gameInternal from './internal';
import * as cloud from '../../features/economy/sim/cloud';
import * as orders from '../../features/economy/sim/orders/orders';
import * as keys from '../../features/economy/sim/keys';
import * as machine from '../../features/board/sim/game/machine';
import * as machineBoot from '../../features/board/sim/game/machineBoot';
import type { MachineOffer } from '../../features/economy/sim/machineOffers';
import { FIRST_MACHINE, freeName } from './machineKinds';
import * as machineTick from '../../features/board/sim/game/machineTick';
import { pacerFor } from '../../features/board/sim/game/pace';
import * as memory from '../../features/memory/sim/memory';
import * as network from '../../features/network/sim/network';
import * as os from '../../features/os/sim/os';
import * as parts from '../../features/board/sim/game/parts';
import * as partsCables from '../../features/board/sim/game/partsCables';
import * as partsInstall from '../../features/board/sim/game/partsInstall';
import * as partsInventory from '../../features/board/sim/game/partsInventory';
import * as partsMove from '../../features/board/sim/game/partsMove';
import * as partsPlace from '../../features/board/sim/game/partsPlace';
import * as partsSwap from '../../features/board/sim/game/partsSwap';
import * as driveSets from '../../features/storage/sim/driveSets';
import * as driveSnap from '../../features/storage/sim/driveSnap';
import * as volumes from '../../features/storage/sim/volumes';
import * as serverCare from '../../features/board/sim/game/serverCare';
import * as serverFeed from '../../features/board/sim/game/serverFeed';
import * as persist from './persist';
import { restoreDrained } from './persistFleet';
import { TRACE_CYCLES } from '../../features/cpu/sim/pipesnap';
import * as sandbox from '../../features/sandbox/sim/sandbox';
import * as saveFormat from './save';
import * as rackGame from './site/rackGame';
import * as deals from '../../features/economy/sim/deals';
import * as shop from '../../features/economy/sim/shop';
import * as snapshot from './snapshot';
import * as summary from './summary';
import { freePlace } from './site/placeGame';
import { savedPlace } from './site/placeSave';
import type { PlaceId } from './site/places';
import type { GameOptions, MachineKind } from './types';
import type { NewMachine } from './typesFleet';

// oxlint-disable-next-line oxc/no-barrel-file -- game.ts is the public face of the game's types
export type * from './types';

/** The feature files' exports, which `Game` has as methods. */
type Features = typeof parts &
  typeof partsInstall &
  typeof partsSwap &
  typeof partsCables &
  typeof partsInventory &
  typeof partsMove &
  typeof partsPlace &
  typeof shop &
  typeof deals &
  typeof sandbox &
  typeof machine &
  typeof machineBoot &
  typeof machineTick &
  typeof serverFeed &
  typeof serverCare &
  typeof volumes &
  typeof driveSets &
  typeof driveSnap &
  typeof bill &
  typeof keys &
  typeof clients &
  typeof hardware &
  typeof os &
  typeof memory &
  typeof network &
  typeof snapshot &
  typeof persist &
  typeof summary &
  typeof rackGame &
  typeof cloud &
  typeof orders &
  typeof businessGame;
// oxlint-disable-next-line typescript/no-empty-interface, typescript/no-empty-object-type, typescript/no-unsafe-declaration-merging -- the merge types the methods that Object.assign puts on the prototype
export interface Game extends Features {}

/** Between the seeds of two machines (the golden ratio of 2^32). */
const SEED_STEP = 0x9e_37_79_b9;
/** Makes the seed of the clients' own stream from the first machine's. */
const MARKET_SEED = 0x3c_6e_f3_72;

// The fields below are the state the feature files share, so none is private.
export class Game extends GameState {
  readonly id: number;
  readonly kind: MachineKind;
  name: string;
  /** A PC: where it stands, or null in Parts (`site/places.ts`). A server has none: its rack says where it is. */
  place: PlaceId | null;
  readonly machine: Machine;
  readonly thermal: boardSim.ThermalModel;
  readonly pch: pchChip.Pch;
  board: boardSim.Board;
  cables: boardSim.Cables = boardSim.noCables();
  /** Energy taken from the wall in W x ticks (a tick is a game second): metered while the machine is on. */
  wattTicks = 0;
  /** What the wall is giving the machine this tick (W), kept for the snapshot. */
  wallW = 0;
  readonly flipRng: Prng;
  /** Build my PC's game: only the shape of a part decides whether it fits (`GameOptions.looseFit`). */
  readonly looseFit: boolean;
  /** `looseFit` only: the socket the OS's drive was in when it left, where `keepOs` puts the OS back. Not saved. */
  osSlot: string | null = null;

  plugged: gameInternal.Key | null = null;
  readonly ports: StoragePort[];
  tpm!: TpmPort;
  /** The maths coprocessor's window on the bus (HELPER.md): empty while the helper slot holds a cache module or nothing. */
  fpu!: FpuPort;
  /** The network interface (docs/NETSTACK.md): the kernel's driver talks to it; the wire (`network.ts`) feeds it and takes what it sends. */
  nic!: Nic;
  readonly npus: NpuPort[] = NPU_PORTS.map((slot, i) => new NpuPort(slot, i));
  readonly gpus: GpuPort[] = GPU_PORTS.map((slot, i) => new GpuPort(slot, i));
  readonly disks = new Map<string, Disk>();
  os: gameInternal.InstalledOs | null = null;
  pchKey: pchChip.PchKey | null = null;
  postError: { reason: string; short: string } | null = null;
  /** Bytes the OS drive had read when the machine booted (for the boot progress bar). */
  bootRead0 = 0;
  /** An install waiting for the running job to finish (not saved). `plug`: a button ordered it, so its fan plugs itself (`fitParts`). `side`: no part of Parts, the fitted radiator (`invId`) goes to that side of the case. */
  pendingSwaps: { invId: string; slotId: string; plug?: boolean; side?: boardSim.RadiatorSide }[] = [];
  /** Ticks the finished key has sat in the port since the halt (auto-eject, see `autoEject`). */
  autoEjectWait = 0;
  /** Base ticks of cold-boot hardware delay left before the CPU starts (the machine is powered but not running yet). */
  bootDelay = 0;
  /** The OS's boot probe of each drive on the bus (not saved): base ticks of scan and repair left, `os.ts` `startMountScan`. */
  readonly mounts = new Map<string, gameInternal.DriveMount>();
  /** Each clock domain's rate before the cpuCyclesPerClock and boost scaling (what `applyRates` set). */
  readonly rateDomains: readonly string[];
  readonly baseRates = new Map<string, { mul: number; div: number }>();
  /** Cycles of history the next snapshot's trace carries: a step of the paused machine asks for more so none of it is lost. */
  traceCycles = TRACE_CYCLES;
  /** The logical core the snapshot's `pipe` (the die's detailed view and the Trace panel) follows (memory.ts `setViewCore`). */
  viewCore = 0;
  /** Runs the machine at a learned pace while it is out of view. */
  readonly pacer = pacerFor(this);
  readonly seed: number;

  /** The first machine of a business of its own (a one-PC game), or with `biz` and `who` one more machine of that business. */
  constructor(opts: GameOptions, biz: Business = new Business(opts), who: NewMachine = FIRST_MACHINE) {
    super(biz);
    this.id = who.id;
    this.kind = who.kind;
    this.name = who.name;
    this.place = who.kind === 'pc' && who.place === undefined ? freePlace(biz) : (who.place ?? null);
    biz.machines.push(this);
    this.seed = opts.seed >>> 0;
    this.looseFit = this.sandbox && Boolean(opts.looseFit);
    this.board = boardSim.createBoard(who.chassis === undefined ? 0 : boardSim.SERVER_BOARD, who.chassis);
    const drives = who.chassis === undefined ? STORAGE_PORTS : DRIVE_BAYS;
    this.ports = drives.map((slot, i) => new StoragePort(slot, i));
    this.rateDomains = ['cpu', 'display', 'tpm', 'helper', 'nic', ...drives, ...GPU_PORTS, ...NPU_PORTS];
    // The machine's memory array is built once at the most the paged OSes can use (1 MiB, their 20-bit virtual space); the installed RAM
    // changes the PCH-reported size (what the OS manages and the screens show), the cache miss penalty and which jobs arrive (EconomyConfig.mix).
    this.flipRng = new Prng((opts.seed ^ 0x5_ee_de_cc) >>> 0); // its own stream: the flips never disturb the machine's or the clients' randomness
    this.machine = new Machine({
      ...boardSim.machineConfigFor(this.board, opts.seed),
      ramSize: gameInternal.MACHINE_RAM_BYTES,
    });
    this.pch = new pchChip.Pch(this.machine.display);
    this.wirePch();
    for (const p of this.ports) {
      p.ram = this.machine.ram;
    }
    for (const p of [...this.ports, ...this.gpus, ...this.npus]) {
      this.machine.addDevice(p);
    }
    this.tpm = new TpmPort(this.machine.bus, this.machine.ram, this.machine.prng);
    this.machine.addDevice(this.tpm);
    this.fpu = new FpuPort(this.machine.bus);
    this.machine.addDevice(this.fpu);
    this.nic = new Nic(this.machine.ram, (line) => {
      this.machine.raise(line);
    });
    this.nic.pull = () => this.wirePull();
    this.nic.wireEmpty = () => this.wireEmpty();
    this.nic.onTransmit = (p) => {
      this.wireSend(p);
    };
    this.machine.addDevice(this.nic);
    this.thermal = new boardSim.ThermalModel(this.machine.prng);
    this.hangFans();
    if (biz.first === this) {
      this.furnish(opts);
    } else {
      this.syncRates(false);
    }
  }

  /** One more machine for `biz`, as it comes from the shop: a case with its board and two basic fans, nothing plugged. */
  static join(biz: Business, who: NewMachine): Game {
    biz.nextMachineId = Math.max(biz.nextMachineId, who.id + 1);
    biz.marketRng ??= new Prng((biz.first.seed ^ MARKET_SEED) >>> 0); // the clients no longer draw from a machine's stream: what they do does not hang on its fans
    return new Game({ seed: (biz.first.seed + Math.imul(who.id - 1, SEED_STEP)) >>> 0 }, biz, who);
  }

  /** A PC from the shop, off, in Parts until the player gives it a place (`placePc`): its case and board, its kit on the shelf. The view stays where it is. */
  addPc({ board, kit }: MachineOffer): Game {
    const { biz } = this;
    const pc = Game.join(biz, { id: biz.nextMachineId, kind: 'pc', name: freeName(biz.machines, 'PC'), place: null });
    pc.board.caseTier = boardSim.caseFor(board);
    pc.board.tier = board;
    pc.syncRates(false);
    this.inventory.push(...kit.map((spec) => ({ id: `inv${this.nextInvId++}`, spec })));
    return pc;
  }

  /** A server from the shop, off and bare in its chassis (the case tier). Its place in a rack is `rackGame.ts`'s. */
  addServer(chassis: number): Game {
    const { biz } = this;
    return Game.join(biz, { id: biz.nextMachineId, kind: 'server', name: freeName(biz.machines, 'Server'), chassis });
  }

  /** The chipset on the bus: its USB port raises an interrupt line, and its phase sets the clock boost. */
  private wirePch(): void {
    this.pch.onUsb = () => {
      this.machine.raise(IRQ.USB);
    };
    this.pch.onPhase = () => {
      this.applyBoost();
    };
    this.machine.addDevice(this.pch);
  }

  /** The case of a PC comes with two basic fans on its front mounts (their cables still out). */
  private hangFans(): void {
    if (this.kind === 'server') {
      return;
    }
    for (const m of ['front0', 'front1']) {
      this.mustInstall('fan92', { slot: m });
    }
  }

  /** What a new game starts with: the crate, the queue, and a built or maxed machine if asked for. */
  private furnish(opts: GameOptions): void {
    // The crate: CPU, PSU, RAM, stock heatsink and its fan. Nothing else is mounted at the start (the monitor is on the desk: `createBoard`).
    for (const spec of ['cpu0', 'psu0', 'ram0', 'cooler0', 'fan92']) {
      this.inventory.push({ id: `inv${this.nextInvId++}`, spec });
    }
    for (const q of this.cfg.startQueue) {
      this.enqueue({ template: q.template, scale: q.scale });
    }
    if (opts.preassembled === true) {
      // A copy: installing takes the item out of the inventory.
      const crate = [...this.inventory];
      for (const it of crate) {
        this.mustInstall(it.spec, { invId: it.id });
      }
      this.cables = boardSim.allCables(this.board);
      this.progress = saveFormat.newProgress(true);
      this.firstBootTick = 0;
      this.syncRates(false);
      if (!this.sandbox) {
        this.powerButton(); // a sandbox machine is assembled but waits for the player's power press
      }
    } else {
      this.syncRates(false);
    }
    // No tutorial in the sandbox: every milestone is reached from the start.
    if (this.sandbox) {
      const all = saveFormat.newProgress();
      for (const k of saveFormat.PROGRESS_KEYS) {
        all[k] = true;
      }
      this.progress = all;
    }
    if (this.sandbox && opts.preassembled === true && opts.maxed === true) {
      this.buildMaxRig();
    }
  }

  /**
   * Rebuild a game from a save (validated; throws Error with a clear message). The machine loads powered off; a
   * plugged key stays plugged and its job restarts from boot at the next power-on. `economy` must match the saving
   * game's. A version 1 save is migrated first (see save.ts).
   */
  static fromSave(input: unknown, economy?: Partial<economyRules.EconomyConfig>): Game {
    const s = saveFormat.parseSave(input);
    const g = new Game({ seed: s.seed, economy, sandbox: s.sandbox === true });
    g.restoreSave(s);
    for (const m of s.machines ?? []) {
      const { id, kind, name, board } = m;
      const chassis = boardSim.isServer(board) ? board.caseTier : undefined;
      new Game({ seed: m.seed }, g.biz, { id, kind, name, chassis, place: savedPlace(m) }).restoreMachine(m);
    }
    restoreDrained(g.biz, s);
    return g;
  }

  /** The link is carrying traffic (up, or up but out of client slots). */
  get linkUsable(): boolean {
    return this.link.state === 'link-up' || this.link.state === 'saturated';
  }

  note(kind: string, text: string): void {
    this.log.push({ tick: this.baseTick, kind, text, ...gameInternal.machineTag(this) });
    if (this.log.length > gameInternal.LOG_CAP * this.biz.machines.length) {
      this.log.shift();
    }
  }
}

Object.assign(
  Game.prototype,
  parts,
  partsInstall,
  partsSwap,
  partsCables,
  partsInventory,
  partsMove,
  partsPlace,
  shop,
  deals,
  sandbox,
  machine,
  machineBoot,
  machineTick,
  serverFeed,
  serverCare,
  volumes,
  driveSets,
  driveSnap,
  bill,
  keys,
  clients,
  hardware,
  os,
  memory,
  network,
  snapshot,
  persist,
  summary,
  rackGame,
  cloud,
  orders,
  businessGame,
);
