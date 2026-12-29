// The rows of the Parts tab: every place of the machine with the part in it, the equal ones as one row. Pure.
import { boardId, caseId, kindOf } from '@/features/economy/ui/shop/pickerKinds';
import type { SelectedKind } from '@/features/economy/ui/shop/pickerTypes';
import { shortName } from '@/features/economy/ui/shop/pickerText';
import type { DeviceSnap, Snapshot } from '@/worker/game/types';
import { placeName } from '../../sim/slotNames';
import { BOARD_TIERS, CASE_TIERS } from '../../sim/specs';

interface Note {
  text: string;
  tone: '' | 'warn' | 'bad';
}

/** A change that waits for this place, with the id that takes it out of the queue. */
interface Waits {
  invId: string;
  text: string;
}

export interface PlaceRow {
  /** The place: its slot, or `board`, `case`. */
  id: string;
  kind: SelectedKind;
  label: string;
  /** The part in it; null: a free place. */
  name: string | null;
  spec: string | null;
  dev: DeviceSnap | null;
  tempC: number | null;
  notes: Note[];
  waits: Waits | null;
}

/** One row, or some equal ones that show as one. */
export interface RowGroup {
  id: string;
  label: string;
  rows: PlaceRow[];
}

/** The order of the rows: what the player changes the most stands first. */
const ORDER: SelectedKind[] = [
  'cpu',
  'cooler',
  'radiator',
  'ram',
  'storage',
  'gpu',
  'npu',
  'nic',
  'psu',
  'board',
  'case',
  'vrm-sink',
  'ram-sink',
  'helper',
  'tpm',
  'fan',
];

/** The short name of a place, by the type of its slot; the rest says `placeName`. */
const SHORT: Record<string, string> = {
  cpu: 'Processor',
  'socket-s': 'Processor',
  cooler: 'Cooler',
  'heatsink-s': 'Cooler',
  dimm: 'Memory',
  sata: 'Drive',
  'drive-bay': 'Drive',
  m2: 'M.2 drive',
  pcie: 'Card',
  atx: 'Power supply',
  'atx-plus': 'Power supply',
  'psu-bay': 'Power supply',
  'vrm-sink': 'Regulator sink',
  'ram-sink': 'Memory sink',
  tpm: 'Secure module',
  helper: 'Helper module',
  radiator: 'Radiator',
};

/** The places with one of their kind in a machine: no number. */
const ONE = new Set(['cpu', 'cooler', 'atx', 'atx-plus', 'vrm-sink', 'ram-sink', 'tpm', 'helper', 'radiator']);

const upper = (x: string): string => `${x.charAt(0).toUpperCase()}${x.slice(1)}`;

function labelOf({ id, type }: Snapshot['slots'][number]): string {
  const short = SHORT[type],
    // (the first M.2 place is `m20`: its type ends with a digit)
    k = /\d+$/u.exec(type === 'm2' ? id.slice(type.length) : id)?.[0];
  if (short === undefined) {
    return upper(placeName(id).replace(/ (?:mount|spot)/u, ''));
  }
  return ONE.has(type) || k === undefined ? short : `${short} ${Number(k) + 1}`;
}

/** The side of the case that a radiator place is at. */
const sideAt = (slot: string): 'front' | 'top' => (slot === 'rad-top' ? 'top' : 'front');

function notesOf(s: Snapshot, d: DeviceSnap): Note[] {
  const notes: Note[] = [];
  if (d.burnt) {
    notes.push({ text: d.worn === undefined ? 'burnt out' : 'dead', tone: 'bad' });
  } else if (d.worn !== undefined) {
    notes.push({ text: 'wears out', tone: 'warn' });
  }
  if (s.os?.deviceId === d.id) {
    notes.push({ text: 'holds the OS', tone: '' });
  }
  if (d.kind === 'radiator') {
    notes.push({ text: `at the ${sideAt(d.slot)}`, tone: '' });
  }
  return notes;
}

/** What waits for this place: a part of Parts, or (at the place of the radiator) its move. */
function waitsAt(s: Snapshot, id: string, dev: DeviceSnap | null): Waits | null {
  const p = s.pendingSwaps.find((x) => (x.side === undefined ? x.target === id : x.invId === dev?.id));
  if (!p) {
    return null;
  }
  if (p.side !== undefined) {
    return { invId: p.invId, text: `moves to the ${p.side}` };
  }
  const name = s.inventory.find((i) => i.id === p.invId)?.name;
  return { invId: p.invId, text: `${name === undefined ? 'The new part' : shortName(name)} goes in` };
}

const HOT_KINDS: ReadonlySet<string> = new Set(['cpu', 'ram', 'gpu', 'npu', 'nic', 'storage']);

function rowAt(s: Snapshot, slot: Snapshot['slots'][number], kind: SelectedKind): PlaceRow {
  const dev = s.devices.find((d) => d.slot === slot.id) ?? null;
  return {
    id: slot.id,
    kind: dev && dev.kind !== 'display' ? dev.kind : kind,
    label: labelOf(slot),
    name: dev && shortName(dev.name),
    spec: dev?.spec ?? null,
    dev,
    tempC: s.powered && dev && HOT_KINDS.has(dev.kind) ? Math.round(dev.tempC) : null,
    notes: dev ? notesOf(s, dev) : [],
    waits: waitsAt(s, slot.id, dev),
  };
}

/** The board and the case, which have no slot. */
function wholeRow(s: Snapshot, kind: 'board' | 'case'): PlaceRow {
  const isBoard = kind === 'board',
    spec = isBoard ? boardId(s.boardTier) : caseId(s.caseTier),
    dead = isBoard && s.board.burnt;
  return {
    id: kind,
    kind,
    label: isBoard ? 'Motherboard' : 'Case',
    name: (isBoard ? BOARD_TIERS[s.boardTier] : CASE_TIERS[s.caseTier])?.name ?? spec,
    spec,
    dev: null,
    tempC: null,
    notes: dead ? [{ text: 'burnt out', tone: 'bad' }] : [],
    waits: waitsAt(s, kind, null),
  };
}

/** The loop has one radiator: its two places are one row, the place where it is or else the first one. */
const spareSide = (s: Snapshot, { id, type, deviceId }: Snapshot['slots'][number]): boolean =>
  type === 'radiator' &&
  deviceId === null &&
  s.slots.some((x) => x.type === 'radiator' && x.id !== id && (x.deviceId !== null || x.id < id));

export function placeRows(s: Snapshot): PlaceRow[] {
  const slots = s.slots.flatMap((slot) => {
    const kind = kindOf(slot.id, s);
    return kind === null || spareSide(s, slot) ? [] : rowAt(s, slot, kind);
  });
  const rank = ({ kind }: PlaceRow): number => (ORDER.includes(kind) ? ORDER.indexOf(kind) : ORDER.length);
  return [...slots, wholeRow(s, 'board'), wholeRow(s, 'case')].toSorted((a, b) => rank(a) - rank(b));
}

/** Equal places from this number on are one row. */
const MANY = { fitted: 3, free: 2 };

const base = (label: string): string => label.replace(/ \d+$/u, '');

/** The rows with nothing to say of their own, by what makes them equal; null: a row of its own. */
function sameAs({ label, name, spec, notes, waits, kind }: PlaceRow): string | null {
  return notes.length > 0 || waits ? null : [kind, base(label), name === null ? 'free' : spec].join('|');
}

/** The rows as the tab shows them: equal places are one row at the place of the first. */
export function rowGroups(rows: readonly PlaceRow[]): RowGroup[] {
  const by = new Map<string, PlaceRow[]>();
  for (const r of rows) {
    const key = sameAs(r) ?? r.id;
    by.set(key, [...(by.get(key) ?? []), r]);
  }
  return [...by].flatMap(([key, all]) => {
    const many = all[0]?.name === null ? MANY.free : MANY.fitted;
    return all.length >= many
      ? { id: key, label: base(all[0]?.label ?? ''), rows: all }
      : all.map((r) => ({ id: r.id, label: r.label, rows: [r] }));
  });
}
