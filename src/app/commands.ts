/* oxlint-disable import/max-dependencies -- one command for each message: the types come from the feature that takes it */
// The UI's commands to the sim: each sends one message (`protocol.ts`, `ToSim`) for the machine in view. `store.ts` exports them.
import type { AcceptRule, RuleId } from '../features/economy/sim/acceptBook';
import type { Balancing } from '../features/network/sim/balancer';
import type { RemoteAct } from '../features/network/sim/controller';
import type { ClientType } from '../features/network/sim/ports';
import type { UplinkPart } from '../features/network/sim/uplink';
import type { PlaceId } from '../worker/game/site/places';
import type { GearKind, RackId } from '../worker/game/site/racks';
import type { CircuitId, Outlet } from '../features/site/sim/types';
import type { AirConOrder } from '../features/site/sim/siteCommands';
import type { FitPart, ToSim } from '../worker/protocol';
import { forView } from './machinesView';
import * as simLink from './simLink';

type SetOrder = Pick<Extract<ToSim, { type: 'makeDriveSet' }>, 'kind' | 'bays' | 'confirm'>;

/** A UI command: it sends the message that its arguments make, to the machine in view. */
const command =
  <A extends unknown[]>(message: (...args: A) => ToSim) =>
  (...args: A): simLink.Sent =>
    simLink.send(forView(message(...args)));

export const purchase = command((id: string, n?: number) => ({ type: 'purchase', id, n }));
/** Sell a spare part from the inventory back for most of its price, and `more` of the same kind with it. */
export const sell = command((invId: string, more?: string[]) => ({ type: 'sell', invId, more }));
/** Sell a whole machine, or a rack with its servers; `keep`: the parts go to Parts. */
export const sellWhole = command((thing: { machine: number } | { rack: RackId }, keep: boolean) => ({
  type: 'sellWhole',
  ...thing,
  keep,
}));
/** Take the last purchase or sale back. */
export const undoDeal = command(() => ({ type: 'undoDeal' }));
/** Drop a part from the queue of installs waiting for the running job (all of them without an id). */
export const cancelSwap = command((invId?: string) => ({ type: 'cancelSwap', invId }));
/** Fit the parts that wait now: the jobs at work start over. */
export const hurrySwap = command(() => ({ type: 'hurrySwap' }));
export const setCpuClock = command((clock: number) => ({ type: 'setCpuClock', clock }));
export const setRamClock = command((deviceId: string, clock: number) => ({ type: 'setRamClock', deviceId, clock }));
export const powerCycle = command(() => ({ type: 'powerCycle' }));
// Assembly and keys (docs/ASSEMBLY.md): each refused action sets `lastError` and always refreshes the snapshot.
export const install = command((invId: string, slotId?: string) => ({ type: 'install', invId, slotId }));
/** Fit several parts in one go. */
export const fitParts = command((parts: FitPart[]) => ({ type: 'fitParts', parts }));
/** `confirm` accepts losing the datasets on a drive. */
export const uninstall = command((deviceId: string, confirm?: boolean) => ({ type: 'uninstall', deviceId, confirm }));
/** The storage controller of a server: its drive sets and hot spares (features/storage/STORAGE.md). */
export const makeDriveSet = command((order: SetOrder) => ({ type: 'makeDriveSet', ...order }));
export const dropDriveSet = command((id: string, confirm: boolean) => ({ type: 'dropDriveSet', id, confirm }));
export const setSpareBay = command((bay: string, on: boolean) => ({ type: 'setSpareBay', bay, on }));
export const connectCable = command((cable: string, port?: string) => ({ type: 'connectCable', cable, port }));
/** `off`: switch a machine that runs on the cable off first. */
export const disconnectCable = command((cable: string, off?: boolean) => ({ type: 'disconnectCable', cable, off }));
export const powerButton = command(() => ({ type: 'powerButton' }));
export const plugKey = command((keyId: number) => ({ type: 'plugKey', keyId }));
/** Plug a key into the port of the machine `machine`, in view or not. */
export const plugKeyAt = (keyId: number, machine: number): simLink.Sent =>
  simLink.send({ type: 'plugKey', keyId, machine });
export const ejectKey = command(() => ({ type: 'ejectKey' }));
/** Decline a waiting job (small reputation cost, free in the sandbox); refusals set `lastError`. */
export const declineKey = command((keyId: number) => ({ type: 'declineKey', keyId }));
export const declineJob = command((id: number) => ({ type: 'declineJob', id }));
/** Take the OS off its drive (back to the inventory). Only while the machine is off. */
export const uninstallOs = command((confirm?: boolean) => ({ type: 'uninstallOs', confirm }));
/** Format a data drive (off only, OS tier 2+); `confirm` accepts losing its datasets. */
export const formatDrive = command((deviceId: string, confirm?: boolean) => ({
  type: 'formatDrive',
  deviceId,
  confirm: confirm ?? false,
}));
/** OS menu: the most queue slots wanted (null: as many as the OS allows). Applies at the next power-on. */
export const setSpoolSlots = command((slots: number | null) => ({ type: 'setSpoolSlots', slots }));
/** OS menu: let a drive hold spool slots or not. Applies at the next power-on. */
export const setDataReserve = command((deviceId: string, blocks: number | null) => ({
  type: 'setDataReserve',
  deviceId,
  blocks,
}));
export const setSpoolAlloc = command((deviceId: string, slots: number | null) => ({
  type: 'setSpoolAlloc',
  deviceId,
  slots,
}));
export const setSpoolDrive = command((deviceId: string, on: boolean) => ({ type: 'setSpoolDrive', deviceId, on }));
/** A drive of any machine. */
export interface DrivePlace {
  machine: number;
  deviceId: string;
}
/** Accept a cloud-storage contract offer on this drive, or turn it down (it just goes away). */
export const acceptContract = command((offerId: number, to: DrivePlace) => ({
  type: 'acceptContract',
  offerId,
  deviceId: to.deviceId,
  machine: to.machine,
}));
export const ignoreContract = command((offerId: number) => ({ type: 'ignoreContract', offerId }));
/** The data of a contract goes to this drive, or stays after all. */
export const moveContract = command((id: number, to: DrivePlace) => ({
  type: 'moveContract',
  id,
  deviceId: to.deviceId,
  machine: to.machine,
}));
export const cancelMove = command((id: number) => ({ type: 'cancelMove', id }));
/** A rule that accepts offers for the player. */
export const setAcceptRule = command((rule: RuleId, set: Partial<Pick<AcceptRule, 'on' | 'least' | 'most'>>) => ({
  type: 'setAcceptRule',
  rule,
  ...set,
}));
/** Take a client order from the job log, or give the running one back. */
export const acceptOrder = command((id: string) => ({ type: 'acceptOrder', id }));
export const stopOrder = command(() => ({ type: 'stopOrder' }));
/** All clients are shared (`balancer`: by the load balancer, else by the router alone), or the player splits the types by hand; and the suggested split in one press. */
export const setSharing = command((on: boolean, balancer?: boolean) => ({ type: 'setSharing', on, balancer }));
export const applySplit = command(() => ({ type: 'applySplit' }));
/** The router's port table: this type of client goes to this machine. */
export const setPort = command((client: ClientType, machine: number) => ({ type: 'setPort', client, machine }));
/** The same for several machines: they share the clients through the load balancer. */
export const setGroup = command((client: ClientType, machines: number[]) => ({ type: 'setGroup', client, machines }));
export const installBalancer = command((machine: number) => ({ type: 'installBalancer', machine }));
export const removeBalancer = command(() => ({ type: 'removeBalancer' }));
export const switchBalancer = command((on: boolean) => ({ type: 'switchBalancer', on }));
export const setBalancing = command((how: Balancing) => ({ type: 'setBalancing', how }));
/** The machine takes no new clients, or takes them again. */
export const setDrain = command((machine: number, on: boolean) => ({ type: 'setDrain', machine, on }));
/** The places of the room (docs/ROOM_PLACES.md): a PC or a rack goes to one, or to Parts (null); then the cords of the PC in view go back in. */
export const placePc = command((machine: number, place: PlaceId | null) => ({ type: 'placePc', machine, place }));
export const placeRack = command((rack: RackId, place: PlaceId | null) => ({ type: 'placeRack', rack, place }));
export const plugRoom = command(() => ({ type: 'plugRoom' }));
/** The racks: buy gear and put it in a unit, move gear, sell it, and a faster uplink for a switch. */
export const rackAdd = command((kind: GearKind, rack: RackId, unit?: number) => ({
  type: 'rackAdd',
  kind,
  rack,
  unit,
}));
export const rackMove = command((id: number, rack: RackId, unit: number) => ({ type: 'rackMove', id, rack, unit }));
export const rackRemove = command((id: number) => ({ type: 'rackRemove', id }));
export const buyUplink = command((id: number, part: UplinkPart) => ({ type: 'buyUplink', id, part }));
/** Asks the management controller of this server to do something, in view or not. */
export const remote = command((act: RemoteAct, machine: number) => ({ type: 'remote', act, machine }));
/** The room's power (features/site): a breaker, the cord of one supply of a machine or of a battery supply, the air conditioner, and the power button of any machine. */
export const setBreaker = command((circuit: CircuitId, on: boolean) => ({ type: 'setBreaker', circuit, on }));
export const setFeed = command((machine: number, supply: number, outlet: Outlet) => ({
  type: 'setFeed',
  machine,
  supply,
  outlet,
}));
export const setBatteryCircuit = command((rack: RackId, circuit: CircuitId) => ({
  type: 'setBatteryCircuit',
  rack,
  circuit,
}));
export const setAirCon = command((order: AirConOrder) => ({ type: 'setAirCon', ...order }));
export const powerButtonAt = command((machine: number) => ({ type: 'powerButton', machine }));
/** Gives any machine a name of the player's own. */
export const nameMachine = command((machine: number, name: string) => ({ type: 'nameMachine', machine, name }));
/** Buys and builds one more machine like the one in view. */
export const copyMachine = command(() => ({ type: 'copyMachine' }));
/** Starts or stops every machine. */
export const powerAll = command((on: boolean) => ({ type: 'powerAll', on }));
/** The laptop: the price for a type of client; start or change a campaign for it (the budget and length are places in the lists on offer); stop one. */
export const setPrice = command((client: string, price: string) => ({ type: 'setPrice', client, price }));
export const promote = command((client: string, budget: number, length: number) => ({
  type: 'promote',
  client,
  budget,
  length,
}));
export const stopPromotion = command((id: number) => ({ type: 'stopPromotion', id }));
// Sandbox tools (docs/SANDBOX.md): the sim refuses them outside a sandbox game.
export const spawnKey = command((template: string, scale?: number) => ({ type: 'spawnKey', template, scale }));
export const clearQueue = command(() => ({ type: 'clearQueue' }));
export const repairAll = command(() => ({ type: 'repairAll' }));
export const failPart = command((deviceId: string, stage: 'warn' | 'dead' | 'ok') => ({
  type: 'failPart',
  deviceId,
  stage,
}));
export const setReputation = command((value: number) => ({ type: 'setReputation', value }));
export const setLevel = command((level: number) => ({ type: 'setLevel', level }));
/** Follow a logical core of a multicore CPU in the die's detail and the Trace panel. */
export const viewCore = command((core: number) => ({ type: 'viewCore', core }));
export const setJobClasses = command((off: string[]) => ({ type: 'setJobClasses', off }));
export const setJobKinds = command((off: string[]) => ({ type: 'setJobKinds', off }));
/** While paused: run the machine a number of CPU cycles, or one whole base tick (the Trace panel's step buttons). */
export const stepCycles = command((cycles: number) => ({ type: 'step', cycles }));
export const stepTick = command(() => ({ type: 'stepTick' }));
/** While paused: tick the card in a PCIe slot for a number of its cycles. */
export const stepGpu = command((slot: string, cycles: number) => ({ type: 'stepGpu', slot, cycles }));
