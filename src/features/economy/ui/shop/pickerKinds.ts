// The part picker's ids: board and case ids, the kind a selected id stands for, and every spec id of a kind.

import { isServer } from '@/features/board/sim/board';
import { SERVER_BOARDS, serverSpecsOfKind } from '@/features/board/sim/serverTakes';
import { ALL_PC_BOARDS, PC_CASES, getSpec, isServerPart, specsOfKind } from '@/features/board/sim/specs';
import { getOsSpec, OS_SPECS } from '@/features/os/sim';
import { getIspSpec, getRouterSpec, ISP_SPECS, ROUTER_SPECS } from '@/features/network/sim/specs';
import type { Snapshot } from '@/worker/game/game';
import { getSiteOffer, SITE_OFFERS } from '@/features/site/sim/siteOffers';
import { RACK_OFFERS, SECOND_PC } from '../../sim/machineOffers';
import type { PickerKind, SelectedKind, SoldKind } from './pickerTypes';

/** Board ids in the board ladder, one per tier. */
export const boardId = (tier: number): string => `board${tier}`;
/** Case ids in the case ladder, one per tier. */
export const caseId = (tier: number): string => `case${tier}`;

const SLOT_KIND: Record<string, SoldKind> = {
  cpu: 'cpu',
  dimm: 'ram',
  atx: 'psu',
  'atx-plus': 'psu',
  cooler: 'cooler',
  sata: 'storage',
  m2: 'storage',
  'vrm-sink': 'vrm-sink',
  'ram-sink': 'ram-sink',
  pcie: 'nic',
  tpm: 'tpm',
  helper: 'helper',
  radiator: 'radiator',
  fan: 'fan',
  'socket-s': 'cpu',
  'heatsink-s': 'cooler',
  'psu-bay': 'psu',
  'fan-bay': 'fan',
  'drive-bay': 'storage',
};

/** The two kinds of machine that the shop sells parts for. */
export type ShopSide = 'pc' | 'server';

/** The kind of machine that the player looks at. */
export const sideOf = (s: Pick<Snapshot, 'boardTier'>): ShopSide => (isServer({ tier: s.boardTier }) ? 'server' : 'pc');

/** The side that a part belongs to: a server's own part, or any other. */
export function sideOfPart(id: string): ShopSide {
  const spec = getSpec(id);
  const board = /^board(?<tier>\d+)$/u.exec(id)?.[1];
  return (spec !== undefined && isServerPart(spec)) || (board !== undefined && isServer({ tier: Number(board) }))
    ? 'server'
    : 'pc';
}

/** World objects that stand for a part kind (the PSU readout, the drive bay...). */
export const WORLD_KIND: Record<string, SelectedKind> = {
  psu: 'psu',
  'psu.readout': 'psu',
  board: 'board',
  case: 'case',
  bay: 'storage',
  os: 'os',
  router: 'router',
  wall: 'isp',
};

/** The kind of a device, or null for the monitor: it is part of the desk, with no card and no ladder. */
const soldKind = (kind: SelectedKind | 'display'): SelectedKind | null => (kind === 'display' ? null : kind);

/** The kind of a spec id or a board or case tier id, if any. */
function kindOfSpecId(id: string): SelectedKind | null {
  if (id === SECOND_PC.id) {
    return 'pc';
  }
  if (RACK_OFFERS.some((o) => o.id === id)) {
    return 'rack';
  }
  if (getSiteOffer(id)) {
    return 'room';
  }
  if (getRouterSpec(id)) {
    return 'router';
  }
  if (getIspSpec(id)) {
    return 'isp';
  }
  const spec = getSpec(id);
  if (spec) {
    return soldKind(spec.kind);
  }
  if (getOsSpec(id)) {
    return 'os';
  }
  if (/^board[0-9]+$/u.test(id)) {
    return 'board';
  }
  if (/^case[0-9]+$/u.test(id)) {
    return 'case';
  }
  return null;
}

/** The kind a selected id stands for, if any (slot, device, inventory item, spec id, world object or board tier). */
export function kindOf(id: string, s: Snapshot): SelectedKind | null {
  const slot = s.slots.find((x) => x.id === id);
  if (slot) {
    return SLOT_KIND[slot.type] ?? null;
  }
  const dev = s.devices.find((d) => d.id === id);
  if (dev) {
    return soldKind(dev.kind);
  }
  if (id.startsWith('inv:')) {
    const it = s.inventory.find((x) => x.id === id.slice(4));
    return it ? soldKind(it.kind) : null;
  }
  const world = WORLD_KIND[id];
  if (world !== undefined) {
    return world;
  }
  return kindOfSpecId(id);
}

const SPEC_KINDS = new Set<PickerKind>([
  'cpu',
  'ram',
  'psu',
  'cooler',
  'fan',
  'storage',
  'vrm-sink',
  'ram-sink',
  'nic',
  'gpu',
  'npu',
  'tpm',
  'helper',
  'radiator',
]);

const isSpecKind = (kind: PickerKind): kind is SoldKind => SPEC_KINDS.has(kind);

/** Every spec id of a kind that this kind of machine takes, ordered by tier (or the board tiers). A server has no case to choose. */
export function catalogOf(kind: PickerKind, side: ShopSide = 'pc'): string[] {
  const server = side === 'server';
  if (kind === 'board') {
    return (server ? SERVER_BOARDS : ALL_PC_BOARDS).map((b) => boardId(b.tier));
  }
  if (kind === 'case') {
    return server ? [] : PC_CASES.map((c) => caseId(c.tier));
  }
  if (isSpecKind(kind)) {
    return (server ? serverSpecsOfKind(kind) : specsOfKind(kind)).map((x) => x.id);
  }
  if (kind === 'os') {
    return OS_SPECS.map((o) => o.id);
  }
  if (kind === 'router') {
    return ROUTER_SPECS.map((r) => r.id);
  }
  if (kind === 'isp') {
    return ISP_SPECS.map((p) => p.id);
  }
  if (kind === 'rack' || kind === 'room') {
    return (kind === 'rack' ? RACK_OFFERS : SITE_OFFERS).map((o) => o.id);
  }
  return kind === 'pc' ? [SECOND_PC.id] : [];
}
