/* oxlint-disable import/max-dependencies -- the shop sells parts, machines, systems, lines and routers */
// The shop and the inventory's category icons, pure logic: every kind of item the game sells, in the order a build meets them.

import {
  BOARD_TIERS,
  CASE_TIERS,
  PC_CASES,
  SERVER_BOARD,
  formOf,
  getSpec,
  specsOfKind,
} from '@/features/board/sim/specs';
import { boardItems, serverItems } from './serverItems';
import { unlockLevelOf } from '../../sim/levelsTable';
import type { Snapshot } from '@/worker/game/game';
import { getOsSpec } from '@/features/os/sim';
import { ISP_SPECS, ROUTER_SPECS } from '@/features/network/sim/specs';
import { KIND_LABEL } from '@/core/ui/logic';
import { SITE_OFFERS, SMALL_SWITCH_OFFER } from '@/features/site/sim/siteOffers';
import { RACK_OFFERS, SECOND_PC } from '../../sim/machineOffers';
import * as picker from './picker';
import type { SelectedKind, SoldKind } from './pickerTypes';

export type ShopKind = SelectedKind;

/** One picture per category, so the inventory and the shop read without words. */
export const KIND_ICON: Record<ShopKind, picker.IconName> = {
  pc: 'pc',
  rack: 'rack',
  room: 'home',
  cpu: 'cpu',
  ram: 'memory',
  cooler: 'tower',
  fan: 'fan',
  psu: 'bolt',
  storage: 'disk',
  board: 'board',
  case: 'case',
  radiator: 'flame',
  'vrm-sink': 'heatsink',
  'ram-sink': 'wave',
  nic: 'net',
  gpu: 'card',
  npu: 'grid',
  tpm: 'lock',
  helper: 'slot',
  os: 'layers',
  router: 'router',
  isp: 'globe',
};

export const SHOP_ORDER: ShopKind[] = [
  'pc',
  'rack',
  'room',
  'case',
  'board',
  'cpu',
  'cooler',
  'fan',
  'radiator',
  'ram',
  'psu',
  'storage',
  'vrm-sink',
  'ram-sink',
  'helper',
  'nic',
  'gpu',
  'npu',
  'tpm',
  'os',
  'router',
  'isp',
];

const isShopKind = (k: string): k is ShopKind => Object.hasOwn(KIND_ICON, k);

/** Category name as the shelf and the shop say it ("Software" for the OS group). */
export const kindLabel = (k: string): string => {
  if (k === 'os') {
    return 'Software';
  }
  return isShopKind(k) ? KIND_LABEL[k] : k;
};
/**
 * A category's short name for the shelf's rail, where it stands beside its icon in a column of about 4 rem: one word, 9 letters at most. The heading,
 * the tooltip and the screen reader say it in full (`kindLabel`).
 */
const RAIL_LABEL: Partial<Record<ShopKind, string>> = {
  rack: 'Rack',
  room: 'Room',
  board: 'Board',
  psu: 'Power',
  storage: 'Drive',
  nic: 'Network',
  gpu: 'Graphics',
  npu: 'AI card',
  tpm: 'Secure',
  helper: 'Helper',
  'vrm-sink': 'VRM sink',
  'ram-sink': 'RAM sink',
  os: 'Software',
  isp: 'Internet',
};
export const railLabel = (k: string): string => (isShopKind(k) ? RAIL_LABEL[k] : undefined) ?? kindLabel(k);
/** A category's opcode tag (SPEC 4.2): the short caps the rail and the spine show before the name. */
const RAIL_TAG: Partial<Record<ShopKind, string>> = {
  rack: 'RCK',
  room: 'RM',
  case: 'CS',
  board: 'MB',
  cpu: 'CPU',
  cooler: 'CL',
  fan: 'FAN',
  radiator: 'RAD',
  ram: 'MEM',
  psu: 'PSU',
  storage: 'SSD',
  'vrm-sink': 'VRM',
  'ram-sink': 'RSK',
  nic: 'NET',
  gpu: 'GPU',
  npu: 'AI',
  tpm: 'SEC',
  helper: 'HLP',
  os: 'OS',
  router: 'RTR',
  isp: 'ISP',
};
export const railTag = (k: string): string => (isShopKind(k) ? RAIL_TAG[k] : undefined) ?? k.slice(0, 3).toUpperCase();
/** The icon of a category, with a plain box for anything unknown. */
export const kindIcon = (k: string): picker.IconName => (isShopKind(k) ? KIND_ICON[k] : 'box');

/** Has this kind a 3D model in the showcase? (Boards, software and plans are not parts you can turn in your hand; a router is.) */
export const hasModel = (k: string | null): boolean =>
  k !== null && k !== '' && !['board', 'os', 'isp', 'pc', 'rack', 'room'].includes(k);

/** The list price of a catalogue item (a part, a board tier or a case tier, an OS, a router or an internet plan), or null for an id it does not know. */
export function priceOf(item: string): number | null {
  const shell = /^(?<kind>board|case)(?<tier>\d+)$/u.exec(item);
  if (shell) {
    return (shell[1] === 'board' ? BOARD_TIERS : CASE_TIERS)[Number(shell[2])]?.price ?? null;
  }
  return (
    getSpec(item)?.price ??
    getOsSpec(item)?.price ??
    ROUTER_SPECS.find((r) => r.id === item)?.price ??
    ISP_SPECS.find((p) => p.id === item)?.price ??
    [SECOND_PC, ...RACK_OFFERS, ...SITE_OFFERS].find((m) => m.id === item)?.price ??
    null
  );
}

/** A part's name in two: the name, and what the catalogue says of it in brackets (`Tiny-5F+I (front end: I-cache)` is `Tiny-5F+I` and `front end: I-cache`). */
export function splitName(name: string): { title: string; detail: string } {
  const parts: Partial<Record<string, string>> = /^(?<title>.*?)\s+\((?<detail>.*)\)$/u.exec(name)?.groups ?? {};
  const { title, detail } = parts;
  return title !== undefined && detail !== undefined ? { title, detail } : { title: name, detail: '' };
}

/** How many of `n` pips a tier lights: at least one, all of them at the kind's top tier. */
export function pips(tier: number, top: number, n = 5): number {
  if (top <= 0) {
    return n;
  }
  return Math.max(1, Math.min(n, Math.round((tier / top) * n)));
}

export type GalleryItem = ReturnType<typeof serverItems>[number];
export interface GalleryGroup {
  key: string;
  kind: picker.PickerKind;
  items: GalleryItem[];
}

/** The device kinds the studio screens list, in the shop's order. */
const GALLERY_KINDS = SHOP_ORDER.filter((k): k is SoldKind => hasModel(k) && k !== 'case' && k !== 'router');

/** Every category of the studio screens, cases and boards first, the router last (the one network prop with a model): the Gallery's rail and Build my PC's shelf take their order from it. */
export const STUDIO_KINDS: readonly string[] = ['case', 'board', ...GALLERY_KINDS, 'router'];

/** Every part the showcase can build, by category (cases first; a server's own parts after the PC's): the gallery's list, and the shop's stills (`tools/stills.mjs`). */
export function galleryGroups(): GalleryGroup[] {
  const out: GalleryGroup[] = [
    {
      key: 'case',
      kind: 'case',
      items: PC_CASES.map((c) => ({ id: `case${c.tier}`, name: c.name, note: `${c.form} case`, tier: c.tier })),
    },
    {
      key: 'board',
      kind: 'board',
      items: boardItems(),
    },
  ];
  for (const k of GALLERY_KINDS) {
    out.push({
      key: k,
      kind: k,
      items: [
        ...specsOfKind(k).map((s) => ({ id: s.id, name: s.name, note: `tier ${s.tier}`, tier: s.tier })),
        ...serverItems(k),
      ],
    });
  }
  out.push({
    key: 'router',
    kind: 'router',
    items: ROUTER_SPECS.map((r) => ({ id: r.id, name: r.name, note: `tier ${r.tier}`, tier: r.tier })),
  });
  return out.filter((g) => g.items.length > 0);
}

/** Ids that get a baked still but no 3D model: their picture is the board's own art (the internet plans), drawn by `tools/stills.mjs`. (An OS is software: it keeps its drawn disc.) */
export const artStillIds = (): string[] => ISP_SPECS.map((p) => p.id);

/** Every id that must have a baked still: all the gallery's parts, the routers and the plans. */
export const stillIds = (): string[] => [...galleryGroups().flatMap((g) => g.items.map((i) => i.id)), ...artStillIds()];

export interface ShopSection {
  kind: ShopKind;
  label: string;
  icon: picker.IconName;
  items: picker.LadderStep[];
}

/** The things that are sold whole (a PC, a rack, a server) stand in the shop from the level before the one that opens them, for as long as there is one to buy. */
function sellsWhole(s: Snapshot, id: string): boolean {
  const offer = s.purchases.find((p) => p.id === id);
  return offer !== undefined && (offer.locked === undefined || offer.locked.level <= s.level.level + 1);
}

/** Has the shop a side for servers yet: the player can have one, or the next level brings it. */
export const sellsServers = (s: Snapshot): boolean =>
  s.sandbox || s.level.level + 1 >= unlockLevelOf(picker.boardId(SERVER_BOARD));

function itemsOf(s: Snapshot, kind: ShopKind, side: picker.ShopSide): picker.LadderStep[] {
  if (kind === 'pc' && side === 'server') {
    return [];
  }
  const all = picker.ladderFor(s, kind, side);
  if (kind === 'room') {
    // (what the room has stays to be seen beside what it can still take)
    const others = all.filter((x) => x.specId !== SMALL_SWITCH_OFFER.id),
      small = all.filter((x) => !others.includes(x) && s.purchases.some((p) => p.id === x.specId));
    // (the small switch comes only when it is of use, and then at any level: a PC waits for it)
    return [...(others.some((x) => sellsWhole(s, x.specId)) ? others : []), ...small];
  }
  return kind === 'pc' || kind === 'rack' ? all.filter((x) => sellsWhole(s, x.specId)) : all;
}

/** Every item the game sells for a PC or for a server (absent: for the machine in view), by category, with its state for this player (buy, poor, blocked, level lock, later, owned, outgrown). */
export function shopFor(s: Snapshot, side: picker.ShopSide = picker.sideOf(s)): ShopSection[] {
  return SHOP_ORDER.map((kind) => ({
    kind,
    label: kindLabel(kind),
    icon: KIND_ICON[kind],
    items: itemsOf(s, kind, side),
  })).filter((x) => x.items.length > 0);
}

/** The spec of the part of this kind that is fitted now (the one a new part would replace), or null. */
export function currentSpecFor(s: Snapshot, kind: string): string | null {
  switch (kind) {
    case 'board': {
      return picker.boardId(s.boardTier);
    }
    case 'case': {
      return picker.caseId(s.caseTier);
    }
    case 'os': {
      return s.os?.spec ?? null;
    }
    case 'router': {
      return s.net.router?.id ?? null;
    }
    case 'isp': {
      return s.net.isp?.id ?? null;
    }
    default: {
      return s.devices.find((d) => d.kind === kind)?.spec ?? null;
    }
  }
}

/** Tier of a spec id, or null when it has none. */
export function tierOfSpec(specId: string): number | null {
  const bm = /^board(?<tier>\d+)$/u.exec(specId);
  if (bm) {
    return formOf(Number(bm[1]));
  }
  const cm = /^case(?<tier>\d+)$/u.exec(specId);
  if (cm) {
    return Number(cm[1]);
  }
  return getOsSpec(specId)?.tier ?? getSpec(specId)?.tier ?? null;
}
