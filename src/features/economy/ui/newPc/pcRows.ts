// The sheet of a new PC (GAME.md "The second PC"): a row for each part, what the row costs, and what can stand there in its place. Pure.
import type { BuildLayout } from '@/features/board/sim/buildspecs';
import * as boardSim from '@/features/board/sim/specs';
import type { PurchaseSnap } from '@/worker/game/types';
import { fitPc, troubleOf } from '../../sim/newPc/pcFit';
import type * as fits from '../../sim/newPc/pcFit';
import { shortName } from '../shop/pickerText';

type Parts = fits.PcWish['parts'];

export interface PcStock {
  /** What the shop sells now. */
  purchases: readonly PurchaseSnap[];
  /** The specs of the free parts in Parts. */
  parts: readonly string[];
}

export type RowId = 'case' | 'board' | 'cpu' | 'cooler' | 'ram' | 'psu' | 'storage' | 'os' | 'gpu' | 'more';

export interface PcRow {
  id: RowId;
  label: string;
  /** The part of the picture. */
  art: string | null;
  name: string;
  /** What is paid for it: 0 when all of it lies in Parts. */
  price: number;
  owned: boolean;
}

export interface PcOption {
  key: string;
  art: string | null;
  name: string;
  price: number;
  owned: boolean;
  picked: boolean;
  /** Why it cannot be chosen, or null. */
  why: string | null;
  /** The PC with it. */
  layout: BuildLayout | null;
}

const LABELS: Readonly<Record<RowId, string>> = {
  case: 'Case',
  board: 'Board',
  cpu: 'Processor',
  cooler: 'Cooler',
  ram: 'Memory',
  psu: 'Power supply',
  storage: 'Drive',
  os: 'System',
  gpu: 'Graphics card',
  more: 'More parts',
};
const ROWS = Object.keys(LABELS).filter((id): id is RowId => id in LABELS);

const PC_BOARDS: ReadonlySet<string> = new Set(boardSim.ALL_PC_BOARDS.map((b) => `board${b.tier}`));

/** What fits a rack only: a server's part, or its board. */
function isForServer(id: string): boolean {
  const spec = boardSim.getSpec(id);
  return spec ? boardSim.isServerPart(spec) : id.startsWith('board') && !PC_BOARDS.has(id);
}

const kindOf = (spec: string): string => boardSim.getSpec(spec)?.kind ?? '';

/** The row that a part belongs to: a fan of the case is with the case, any other fan with the cooler. */
function rowOf({ caseTier }: BuildLayout, { spec, slot }: { spec: string; slot?: string }): RowId {
  const kind = kindOf(spec);
  if (kind === 'fan') {
    const mounts: readonly string[] = boardSim.caseMounts(caseTier);
    return slot !== undefined && mounts.includes(slot)
      ? 'case'
      : (slot?.startsWith('cooler') === true && 'cooler') || 'more';
  }
  if (kind === 'radiator') {
    return 'cooler';
  }
  return ROWS.find((id) => id === kind) ?? 'more';
}

function specsIn(layout: BuildLayout, row: RowId): string[] {
  const { caseTier, boardTier, parts, os = 0 } = layout,
    own = parts.filter((p) => rowOf(layout, p) === row).map((p) => p.spec),
    first = { case: [`case${caseTier}`], board: [`board${boardTier}`], os: os > 0 ? [`os${os}`] : [] };
  return [...(row === 'case' || row === 'board' || row === 'os' ? first[row] : []), ...own];
}

const isFan = (spec: string): boolean => kindOf(spec) === 'fan';
const isUsed = (spec: string): boolean => boardSim.getSpec(spec)?.used !== undefined;

const nameOf = ({ purchases }: PcStock, spec: string): string =>
  shortName(purchases.find((p) => p.id === spec)?.name ?? boardSim.getSpec(spec)?.name ?? spec);

/** "2 x DDR4 128K", "Mid tower, 2 fans". */
function wordsOf(stock: PcStock, specs: readonly string[]): string {
  const fans = specs.filter((x) => isFan(x)).length,
    others = [...new Set(specs.filter((x) => !isFan(x)))].map((spec) => {
      const n = specs.filter((x) => x === spec).length;
      return `${n > 1 ? `${n} x ` : ''}${nameOf(stock, spec)}`;
    });
  return [...others, ...(fans > 0 ? [`${fans} ${fans === 1 ? 'fan' : 'fans'}`] : [])].join(', ') || 'None';
}

/** What these parts cost; `left`: the parts that lie in Parts, less those that go into it. */
function costOf({ purchases }: PcStock, specs: readonly string[], left: string[]): { price: number; owned: boolean } {
  const missing = specs.filter((spec) => {
    const at = left.indexOf(spec);
    if (at !== -1) {
      left.splice(at, 1);
    }
    return at === -1;
  });
  return {
    price: missing.reduce((sum, spec) => sum + (purchases.find((p) => p.id === spec)?.price ?? 0), 0),
    owned: specs.length > 0 && missing.length === 0,
  };
}

/** Every row of the sheet. Their prices together are what the parts cost: a part in Parts pays for one row only. */
export function rowsOf(layout: BuildLayout, stock: PcStock): PcRow[] {
  const left = [...stock.parts];
  return ROWS.map((id) => {
    const specs = specsIn(layout, id),
      { price, owned } = costOf(stock, specs, left);
    return { id, label: LABELS[id], art: specs[0] ?? null, name: wordsOf(stock, specs), price, owned };
  }).filter((r) => r.id !== 'more' || r.art !== null);
}

/** What the shop sells of a kind, and what the player has of it (a second-hand part is no part to buy for a new PC). */
function soldOf({ purchases, parts }: PcStock, kind: string): string[] {
  const has = (spec: string): boolean =>
    (kind === 'case' || kind === 'board' || kind === 'os' ? spec.startsWith(kind) : kindOf(spec) === kind) &&
    !isForServer(spec);
  return [
    ...new Set([
      ...purchases.filter((p) => has(p.id) && !isUsed(p.id)).map((p) => p.id),
      ...parts.filter((spec) => has(spec)),
    ]),
  ];
}

const tierOf = (id: string): number => Number(id.replace(/^\D+/u, ''));

/** The fans of the case in another one: on the same mounts, of the size that it takes. */
function inCase(layout: BuildLayout, caseTier: number): fits.PcWish {
  const mounts: readonly string[] = boardSim.caseMounts(caseTier),
    size = boardSim.CASE_TIERS[caseTier]?.fanSize ?? 120,
    same = boardSim.CASE_TIERS[layout.caseTier]?.fanSize === size;
  return {
    ...layout,
    caseTier,
    parts: layout.parts.flatMap((p) => {
      if (rowOf(layout, p) !== 'case') {
        return [p];
      }
      return mounts.includes(p.slot) ? [{ spec: same ? p.spec : boardSim.basicFan(size).id, slot: p.slot }] : [];
    }),
  };
}

/** The fans that a cooler needs: on each of its own spots, or on the side of the case that its radiator hangs on. */
function coolerFans({ caseTier }: BuildLayout, spec: string, side: string | null): Parts {
  const part = boardSim.getSpec(spec),
    spots = part?.kind === 'cooler' ? part.fanSpots : undefined,
    own = Array.from({ length: spots?.n ?? 0 }, (_, i) => ({
      spec: boardSim.basicFan(spots?.size ?? 120).id,
      slot: `cooler0.fan${i}`,
    })),
    size = boardSim.CASE_TIERS[caseTier]?.fanSize ?? 120,
    behind = boardSim
      .caseMounts(caseTier)
      .filter((m) => side !== null && m.startsWith(side))
      .map((slot) => ({ spec: boardSim.basicFan(size).id, slot }));
  return [...own, ...behind];
}

/** A PC with this in the row `row`, in place of what is there. */
function swapped(layout: BuildLayout, row: RowId, specs: readonly string[]): fits.PcWish {
  const rest = layout.parts.filter((p) => rowOf(layout, p) !== row),
    [first = ''] = specs;
  if (row === 'case') {
    return inCase(layout, tierOf(first));
  }
  if (row === 'board') {
    return { ...layout, boardTier: tierOf(first) };
  }
  if (row === 'os') {
    return { ...layout, os: tierOf(first) };
  }
  if (row === 'cooler') {
    const side = specs.length > 1 ? 'top' : null,
      fans = coolerFans(layout, first, side),
      stays = rest.filter((p) => !fans.some((f) => f.slot === p.slot)),
      cooler = specs.map((spec) => (kindOf(spec) === 'radiator' ? { spec, slot: 'rad-top' } : { spec }));
    return { ...layout, parts: [...stays, ...cooler, ...fans] };
  }
  return { ...layout, parts: [...rest, ...specs.map((spec) => ({ spec }))] };
}

/** All that can stand in a row: a liquid cooler with each radiator, a stick of memory and a pair of them, a PC without a graphics card. */
function choicesFor(row: RowId, stock: PcStock): string[][] {
  if (row === 'more') {
    return [[]];
  }
  if (row === 'ram') {
    return soldOf(stock, 'ram').flatMap((spec) => [[spec], [spec, spec]]);
  }
  if (row === 'cooler') {
    const radiators = soldOf(stock, 'radiator');
    return soldOf(stock, 'cooler').flatMap((spec) => {
      const part = boardSim.getSpec(spec);
      return part?.kind === 'cooler' && part.loop ? radiators.map((r) => [spec, r]) : [[spec]];
    });
  }
  const sold = soldOf(stock, row).map((spec) => [spec]);
  return row === 'gpu' ? [[], ...sold] : sold;
}

/** Why the shop does not sell it to this player: a level, or that it has no such thing. */
function lockOf({ purchases, parts }: PcStock, specs: readonly string[]): string | null {
  const left = [...parts],
    toBuy = specs.filter((spec) => {
      const at = left.indexOf(spec);
      return at === -1 || left.splice(at, 1).length === 0;
    }),
    level = Math.max(0, ...toBuy.map((spec) => purchases.find((p) => p.id === spec)?.locked?.level ?? 0));
  return level > 0 ? `from level ${level}` : null;
}

const same = (a: readonly string[], b: readonly string[]): boolean => a.toSorted().join('+') === b.toSorted().join('+');

/** What the row can have in place of what it has. One that does not go with the other parts says why. */
export function optionsOf(layout: BuildLayout, row: RowId, stock: PcStock): PcOption[] {
  const now = fitPc(layout),
    had = new Set((now.ok ? troubleOf(now.board, layout.os) : []).map((t) => t.id)),
    others = new Set(ROWS.filter((r) => r !== row)),
    // (what the other rows take from Parts is not there for this one)
    left = [...stock.parts];
  for (const id of others) {
    costOf(stock, specsIn(layout, id), left);
  }
  const free = { ...stock, parts: left },
    current = specsIn(layout, row).filter((x) => (row === 'case' || row === 'cooler' ? kindOf(x) !== 'fan' : true)),
    choices = choicesFor(row, stock),
    all = choices.some((c) => same(c, current)) ? choices : [current, ...choices];
  return all.map((specs) => {
    const picked = same(specs, current),
      made = picked ? now : fitPc(swapped(layout, row, specs)),
      fault = made.ok ? troubleOf(made.board, made.layout.os).find((t) => !had.has(t.id))?.text : made.reason,
      whole = made.ok ? specsIn(made.layout, row) : specs,
      { price, owned } = costOf(stock, whole, [...left]);
    return {
      key: specs.join('+') || 'none',
      art: specs[0] ?? null,
      name: wordsOf(stock, whole),
      price,
      owned,
      picked,
      why: picked ? null : (lockOf(free, whole) ?? fault ?? null),
      layout: made.ok ? made.layout : null,
    };
  });
}
