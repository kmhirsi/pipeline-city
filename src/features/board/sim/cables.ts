// Cables: which board connectors are plugged, and what the machine needs to boot. Plain data; the Game owns the state.
// The catalogue, and which part each cable belongs to, are in `cableList.ts`.

import { deviceSpec, fansOn, findDevices, hostSpots, isServer, mountFan, specOfDevice } from './board';
import type * as boardTypes from './board';
import { pcieLeadsHave, pcieLeadsNeeded } from './boardPower';
import { placeName } from './slotNames';
import { cardLeads } from './specs';
import type * as specsTypes from './specs';
import { bayOf, cablesOf, isFanCable, mountName, noCables, PCIE_LEADS, pcieLeadNo, spec } from './cableList';
import type * as cableListTypes from './cableList';

export type { CableId, Cables } from './cableList';
export { PCIE_LEADS, CABLE_IDS, cablesOf, isFanCable, noCables, hotPluggable, cableName } from './cableList';

function blockedSinkFan(board: boardTypes.Board, kind: 'vrm-sink' | 'ram-sink'): string | null {
  const what = kind === 'vrm-sink' ? 'VRM' : 'RAM VRM';
  const [sink] = findDevices(board, kind);
  if (!sink || !hostSpots(sink)) {
    return `no ${what} fan fins installed`;
  }
  return fansOn(board, sink.slot).length > 0 ? null : `no fan on the ${what} fan fins`;
}

function blockedCpuFan(board: boardTypes.Board): string | null {
  const [cooler] = findDevices(board, 'cooler');
  if (!cooler) {
    return 'no CPU cooler installed for the CPU fan cable';
  }
  if (specOfDevice(cooler, 'cooler').loop !== undefined || fansOn(board, cooler.slot).length > 0) {
    return null;
  }
  return 'no fan on the CPU heatsink';
}

function blockedPcieLead(board: boardTypes.Board, id: string): string | null {
  const lead = pcieLeadNo(id);
  if (lead <= 0) {
    return null;
  }
  const have = pcieLeadsHave(board);
  if (have >= lead) {
    return null;
  }
  if (have === 0) {
    return 'this PSU has no PCIe power lead';
  }
  return `this PSU has only ${have} PCIe power lead${have === 1 ? '' : 's'}`;
}

function missingSource(board: boardTypes.Board, from: specsTypes.DeviceKind, name: string): string | null {
  if (findDevices(board, from).length > 0) {
    return null;
  }
  const suffix = /(?:cable|cord)$/iu.test(name) ? '' : ' cable';
  return `no ${from.toUpperCase()} installed for the ${name}${suffix}`;
}

/** Why a cable cannot be plugged in right now (its source part is missing), or null if it can. */
export function cableBlocked(board: boardTypes.Board, id: cableListTypes.CableId): string | null {
  const c = spec(id, board);
  if (!c) {
    return `unknown cable "${id}"`;
  }
  if (c.from === 'router' || c.from === 'case') {
    return null; // the Game owns the router and the port choice; the case brings its own hub
  }
  if (c.from === 'fan') {
    return mountFan(board, c.id.slice(4)) ? null : `no fan on the ${mountName(c.id.slice(4))} mount`;
  }
  if (c.id === 'vrmfan' || c.id === 'ramfan') {
    return blockedSinkFan(board, c.id === 'vrmfan' ? 'vrm-sink' : 'ram-sink');
  }
  if (c.id === 'cpufan') {
    return blockedCpuFan(board);
  }
  const bay = bayOf(c.id);
  if (bay !== null && !board.devices.some((d) => d.slot === bay)) {
    return `no supply in ${placeName(bay)} for the ${c.name}`;
  }
  return missingSource(board, c.from, c.name) ?? blockedPcieLead(board, c.id);
}

/** Does a part installed now need this cable? Every cable but the PCIe leads and the fans' always does (the machine is not complete without it); lead N only while the cards take N leads or more, a fan's only while the fan is there. */
export function cableNeeded(board: boardTypes.Board, id: cableListTypes.CableId): boolean {
  const lead = pcieLeadNo(id);
  if (lead > 0) {
    return lead <= pcieLeadsNeeded(board);
  }
  if (isFanCable(id) || bayOf(id) !== null) {
    return cableBlocked(board, id) === null;
  }
  return true;
}

/** Everything plugged that has something to plug into (with a `board`, the cables of the parts and the case it has: no PSU, no leads and no cord). */
export const allCables = (board?: boardTypes.Board): cableListTypes.Cables => {
  if (board && isServer(board)) {
    const own = cablesOf(board).map((c) => [c.id, c.id !== 'lan' && cableExists(board, c.id)] as const);
    return { ...noCables(), ...Object.fromEntries(own) };
  }
  const c: cableListTypes.Cables = {
    atx: true,
    cpu: true,
    video: true,
    lan: false,
    pcmains: true,
    pcie: false,
    pcie2: false,
    pcie3: false,
    pcie4: false,
    cpufan: true,
    vrmfan: !board,
    ramfan: !board,
    sysfan: true,
  };
  if (board) {
    for (const s of cablesOf(board)) {
      if (isFanCable(s.id) || s.id === 'atx' || s.id === 'cpu' || s.id === 'video' || s.id === 'pcmains') {
        c[s.id] = cableBlocked(board, s.id) === null;
      }
    }
  }
  return c;
};

/** One PCIe lead and the card socket it plugs into: the card's slot and which of its sockets (0 = the first). */
export interface LeadPlug {
  lead: cableListTypes.PcieLeadId;
  slot: string;
  plug: number;
}

/** Deal the leads out to the working cards in slot order, each card taking `cardLeads` of them. The render and the sim share this, so a lead goes to the socket the board shows. */
export function assignLeads(cards: readonly { slot: string; loadW: number }[]): LeadPlug[] {
  const out: LeadPlug[] = [];
  for (const c of cards.toSorted((a, b) => a.slot.localeCompare(b.slot))) {
    for (let k = 0; k < cardLeads(c); k++) {
      const lead = PCIE_LEADS[out.length];
      if (lead) {
        out.push({ lead, slot: c.slot, plug: k });
      }
    }
  }
  return out;
}

/** Lead cable ids (`pcie`...) that feed this card, in the order of the leads used. */
export const cardLeadIds = (board: boardTypes.Board, dev: boardTypes.InstalledDevice): cableListTypes.PcieLeadId[] => {
  const cards = board.devices
    .filter((d) => d.burnt !== true && (deviceSpec(d).kind === 'gpu' || deviceSpec(d).kind === 'npu'))
    .map((d) => ({ slot: d.slot, loadW: deviceSpec(d).loadW }));
  return assignLeads(cards)
    .filter((l) => l.slot === dev.slot)
    .map((l) => l.lead);
};

/** Is the card fully fed: slot power only, or all its leads plugged? An unfed card does not start. */
export const cardPowered = (
  board: boardTypes.Board,
  cables: cableListTypes.Cables,
  dev: boardTypes.InstalledDevice,
): boolean => cardLeadIds(board, dev).every((id) => cables[id] === true);

export function connectCable(
  board: boardTypes.Board,
  cables: cableListTypes.Cables,
  id: string,
): boardTypes.Result<{ cable: cableListTypes.CableId }> {
  const c = spec(id, board);
  if (!c) {
    return { ok: false, reason: `unknown cable "${id}"` };
  }
  if (cables[c.id] === true) {
    return { ok: false, reason: `${c.name} is already connected` };
  }
  if (c.from === 'router') {
    return { ok: false, reason: 'the ethernet cable is plugged in through the network (Game.connectCable)' };
  }
  const why = cableBlocked(board, c.id);
  if (why !== null) {
    return { ok: false, reason: why };
  }
  cables[c.id] = true;
  return { ok: true, cable: c.id };
}

export function disconnectCable(
  cables: cableListTypes.Cables,
  id: string,
  board?: boardTypes.Board,
): boardTypes.Result<{ cable: cableListTypes.CableId }> {
  const c = spec(id, board);
  if (!c) {
    return { ok: false, reason: `unknown cable "${id}"` };
  }
  if (cables[c.id] !== true) {
    return { ok: false, reason: `${c.name} is not connected` };
  }
  cables[c.id] = false;
  return { ok: true, cable: c.id };
}

/** Unplug every cable whose source part is gone (after an uninstall or swap). Returns the cables that came off. */
export function pruneCables(board: boardTypes.Board, cables: cableListTypes.Cables): cableListTypes.CableId[] {
  const off: cableListTypes.CableId[] = [];
  for (const c of cablesOf(board)) {
    if (c.from === 'router' || c.from === 'case') {
      continue;
    }
    if (cables[c.id] === true && (cableBlocked(board, c.id) !== null || pcieLeadNo(c.id) > pcieLeadsNeeded(board))) {
      // (a lead no card takes any more comes off too)
      cables[c.id] = false;
      off.push(c.id);
    }
  }
  return off;
}

/**
 * The cables that exist now and would not once the device `devId` was gone: its own (the PSU's leads and cord, a fan's cord) and a PCIe
 * lead no card needs any more. They go back into their part with it: Build my PC reels them in before the part comes out (`BuildStage.takeOut`).
 */
function cableExists(board: boardTypes.Board, id: cableListTypes.CableId): boolean {
  return cableBlocked(board, id) === null && cableNeeded(board, id);
}

export function cablesLost(board: boardTypes.Board, devId: string): cableListTypes.CableId[] {
  const left: boardTypes.Board = { ...board, devices: board.devices.filter((d) => d.id !== devId) };
  return cablesOf(board)
    .filter((c) => cableExists(board, c.id) && !cableExists(left, c.id))
    .map((c) => c.id);
}
