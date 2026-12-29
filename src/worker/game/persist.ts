// Game feature: the save. Writing the game's state out (docs/SAVE.md); putting a parsed save back into a fresh game is in persistRestore.ts.
// Every export is a `Game` method (see game.ts).

import { boardToJson, cablesOf, deviceSpec } from '../../features/board/sim';
import { saveBusiness } from '../../features/business/sim/businessSave';
import { saveOrders } from '../../features/economy/sim/orders/ordersSave';
import { savedBalancer } from '../../features/network/sim/balancerSave';
import type { Game } from './game';
import type { Key } from './internal';
import { FIRST_MACHINE, FIRST_PLACE, SECOND_PLACE } from './machineKinds';
import { savedServer } from './persistServer';
import * as saveFormat from './save';
import { savedSite } from './site/siteSave';

export { restoreOrders } from '../../features/economy/sim/orders/ordersSave';
export { restoreContracts, restoreDisks } from './persistDisks';
export { restoreMachine, restoreSave } from './persistRestore';

type Save = saveFormat.Save;

const savedKey = (k: Key): saveFormat.SavedKey => ({
  id: k.id,
  template: k.template,
  seed: k.seed,
  scale: k.scale,
  arrival: k.arrival,
  deadline: k.deadline,
  cls: k.cls,
  retired: k.retired,
  ...(k.pluggedAt ? { pluggedAt: k.pluggedAt } : {}),
});

const savedPlugged = (p: NonNullable<Game['plugged']>): saveFormat.SavedPlugged => ({
  ...savedKey(p),
  attempts: p.attempts,
  pluggedAt: p.pluggedAt,
  done: p.done,
  doneAt: p.doneAt,
  result: p.result,
  ...(p.done && p.ranAt !== undefined ? { ranAt: p.ranAt } : {}),
});

type CounterFields =
  | 'version'
  | 'seed'
  | 'prngState'
  | 'money'
  | 'baseTick'
  | 'nextKeyId'
  | 'completed'
  | 'errors'
  | 'dropped'
  | 'avgTurnaround'
  | 'lastCompleted'
  | 'board'
  | 'inventory'
  | 'nextInvId';

const savedCounters = (g: Game): Pick<Save, CounterFields> => ({
  version: saveFormat.SAVE_VERSION,
  seed: g.seed,
  prngState: g.machine.prng.getState(),
  money: g.money,
  baseTick: g.baseTick,
  nextKeyId: g.nextKeyId,
  completed: g.completed,
  errors: g.errors,
  dropped: g.dropped,
  avgTurnaround: g.avgTurnaround,
  lastCompleted: g.lastCompleted && { ...g.lastCompleted },
  board: boardToJson(g.board),
  inventory: g.inventory.map((i) => ({ ...i })),
  nextInvId: g.nextInvId,
});

type MachineFields = 'cables' | 'tray' | 'plugged' | 'tripped' | 'progress' | 'os' | 'firstBootTick';

/** Every cable of this case said outright (a missing fan cable reads as plugged: the saves from before them). */
const savedCables = (g: Game): Save['cables'] => ({
  ...g.cables,
  ...Object.fromEntries(cablesOf(g.board).map((c) => [c.id, Boolean(g.cables[c.id])])),
});

const savedOs = ({ os }: Game): Save['os'] => os && { spec: os.spec.id, deviceId: os.deviceId };

const savedMachine = (g: Game): Pick<Save, MachineFields> => ({
  cables: savedCables(g),
  tray: g.tray
    .waiting()
    .toSorted((a, b) => a.id - b.id)
    .map((k) => savedKey(k)),
  plugged: g.plugged && savedPlugged(g.plugged),
  tripped: g.thermal.power.tripped,
  progress: { ...g.progress },
  os: savedOs(g),
  firstBootTick: g.firstBootTick,
});

const savedSandbox = (g: Game): Partial<Pick<Save, 'sandbox' | 'sandboxLevel' | 'sandboxOff' | 'sandboxKindsOff'>> =>
  g.sandbox
    ? {
        sandbox: true,
        sandboxLevel: g.sandboxLevel,
        ...(g.sandboxOff.size > 0 ? { sandboxOff: [...g.sandboxOff] } : {}),
        ...(g.sandboxKindsOff.size > 0 ? { sandboxKindsOff: [...g.sandboxKindsOff] } : {}),
      }
    : {};

type ClientFields = 'clientBase' | 'level' | 'levelTicks' | 'declined' | 'expired' | 'repParts' | 'jobDex' | 'jobLog';

/** A deep copy as the save file holds it: JSON drops `undefined` fields, which `structuredClone` would keep. */
// oxlint-disable-next-line unicorn/prefer-structured-clone, typescript/no-unsafe-return -- a JSON round trip of a `T` is a `T` for these plain records
const asSaved = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const savedClients = (g: Game): Pick<Save, ClientFields> => ({
  clientBase: g.clientBase,
  level: g.lvl,
  levelTicks: Object.fromEntries(Object.entries(g.levelTicks).map(([k, v]) => [k, v])),
  declined: g.declined,
  expired: g.expired,
  ...(Object.keys(g.repParts).length > 0 ? { repParts: asSaved(g.repParts) } : {}),
  ...(Object.keys(g.dex).length > 0 ? { jobDex: asSaved(g.dex) } : {}),
  ...(g.jobLog.length > 0 ? { jobLog: asSaved(g.jobLog) } : {}),
});

const savedContracts = (g: Game): Pick<Save, 'contracts'> =>
  g.contracts.length > 0 || g.contractOffers.length > 0 || g.nextContractId > 1
    ? {
        contracts: {
          nextId: g.nextContractId,
          rng: g.contractRng.getState(),
          offers: asSaved(g.contractOffers),
          active: asSaved(g.contracts),
        },
      }
    : {};

/** The OS menu's settings, only the ones that differ from the default (none: no block). */
function savedOsConfig({ osCfg }: Game): Pick<Save, 'osConfig'> {
  const config = {
    ...(osCfg.spoolSlots === null ? {} : { spoolSlots: osCfg.spoolSlots }),
    ...(osCfg.spoolOff.length > 0 ? { spoolOff: [...osCfg.spoolOff] } : {}),
    ...(Object.keys(osCfg.spoolAlloc).length > 0 ? { spoolAlloc: { ...osCfg.spoolAlloc } } : {}),
    ...(Object.keys(osCfg.dataReserve).length > 0 ? { dataReserve: { ...osCfg.dataReserve } } : {}),
  };
  return Object.keys(config).length > 0 ? { osConfig: config } : {};
}

const savedBill = (g: Game): Pick<Save, 'bill'> =>
  g.sandbox
    ? {}
    : {
        bill: {
          wh: g.wattTicks / 3600,
          billedWh: g.billedWh,
          nextTick: g.nextBillTick,
          unpaid: g.unpaid,
          unpaidSince: g.unpaidSince,
          powerCut: g.powerCut,
          paid: g.billPaid,
          last: g.lastBill && { ...g.lastBill },
        },
      };

/** The drives that hold something, and the video cable's port if it is not the board's. */
function savedDrives(g: Game): Pick<Save, 'disks'> {
  const disks = g.savedDisks();
  return disks.length > 0 ? { disks } : {};
}
const savedVideo = ({ video }: Game): Pick<Save, 'video'> => (video === 'board' ? {} : { video });

/** A machine after the first one. */
const savedOther = (g: Game): saveFormat.SavedMachine => ({
  id: g.id,
  kind: g.kind,
  name: g.name,
  seed: g.seed,
  prngState: g.machine.prng.getState(),
  errors: g.errors,
  board: boardToJson(g.board),
  cables: savedCables(g),
  plugged: g.plugged && savedPlugged(g.plugged),
  tripped: g.thermal.power.tripped,
  os: savedOs(g),
  lan: g.lan,
  spool: g.spool.map((k) => savedKey(k)),
  wh: g.wattTicks / 3600,
  ...savedDrives(g),
  ...savedVideo(g),
  ...savedOsConfig(g),
  ...savedServer(g),
  ...saveFormat.savedWaiting(g),
  ...(g.kind === 'pc' && g.place !== SECOND_PLACE ? { place: g.place } : {}),
});

/** The other machines and what the business keeps about them; nothing in a game that has only ever had one PC. */
function savedFleet({ biz, name, place }: Game): Pick<Save, 'machines' | 'fleet'> {
  const { machines, room, nextMachineId, marketRng } = biz,
    focus = biz.inView.id;
  if (
    nextMachineId === FIRST_MACHINE.id + 1 &&
    name === FIRST_MACHINE.name &&
    place === FIRST_PLACE &&
    Object.keys(room.ports).length === 0 &&
    !room.balancer.owned
  ) {
    return {};
  }
  return {
    machines: machines.slice(1).map((g) => savedOther(g)),
    fleet: {
      nextId: nextMachineId,
      firstName: name,
      ...(place !== FIRST_PLACE && { firstPlace: place }),
      ...(focus !== FIRST_MACHINE.id && { focus }),
      clientRng: marketRng && marketRng.getState(),
      ports: { ...room.ports },
      sharing: room.sharing,
      ...savedBalancer(room.balancer),
      ...(machines.some((g) => g.draining) && { drained: machines.filter((g) => g.draining).map((g) => g.id) }),
    },
  };
}

/** Config-only save (no pipeline, registers or RAM) of the whole business, whichever machine is asked. See docs/SAVE.md. */
export function toSave(this: Game): Save {
  const { first } = this.biz;
  return {
    ...savedCounters(first),
    ...savedMachine(first),
    ...savedSandbox(first),
    ...savedClients(first),
    net: first.savedNet(savedKey),
    ...savedDrives(first),
    ...savedContracts(first),
    ...saveOrders(first.orders),
    ...savedVideo(first),
    ...savedOsConfig(first),
    ...saveFormat.savedWaiting(first),
    ...savedBill(first),
    ...savedFleet(first),
    ...savedSite(first.biz.site),
    ...saveBusiness(first.trade),
  };
}

/**
 * The drives as logical records (docs/SAVE.md "Disks"): each ledger file, the blocks written outside files, the mount flag, the wear and bad groups
 * of the media (and of a mirror's second member). Never bytes. A drive that holds nothing and never wore is left out. A server's drive sets come first.
 */
export function savedDisks(this: Game): saveFormat.SavedDisk[] {
  const out: saveFormat.SavedDisk[] = [];
  const fitted = this.board.devices.filter((d) => deviceSpec(d).kind === 'storage');
  for (const { id } of [...this.driveSets, ...fitted]) {
    const disk = this.disks.get(id);
    if (!disk) {
      continue;
    }
    const media = disk.mediaState();
    const twin = disk.twin?.mediaState();
    const files = disk.fs.records();
    const worn =
      media.wear.length > 0 ||
      media.bad.length > 0 ||
      (twin !== undefined && (twin.wear.length > 0 || twin.bad.length > 0));
    if (disk.mount === 'unformatted' && files.length === 0 && !worn) {
      continue;
    }
    const written = disk.fs.writtenOutsideFiles();
    out.push({
      deviceId: id,
      mount: disk.mount,
      files,
      ...(written.length > 0 ? { written } : {}),
      media,
      ...(twin ? { twin } : {}),
    });
  }
  return out;
}

/** The network block of the save: plan, router, cable, offers (downloads in flight to any machine restart as offers) and the spool. */
export function savedNet(this: Game, sk: (k: Key) => saveFormat.SavedKey): saveFormat.SavedNet {
  const coming = this.biz.machines.flatMap((g) => [...g.downloads.map((t) => t.key), ...g.rx]);
  const offers = [...this.offersQ.waiting(), ...coming].toSorted((a, b) => a.id - b.id);
  return {
    ispTier: this.ispTier,
    routerTier: this.routerTier,
    lan: this.lan,
    networkLinked: this.networkLinked,
    deadTicks: this.deadTicks,
    offers: offers.map((k) => sk(k)),
    spool: this.spool.map((k) => sk(k)),
  };
}
