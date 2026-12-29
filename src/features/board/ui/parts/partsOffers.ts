// What fits in a place of the machine: the parts that the player has or can buy, the better ones apart, with what changes. The rules are those of the shop's ladder
// (`pickerLadder.ts`), of its answers (`choice/fit.ts`) and of the game's own `install`, tried on a copy (`sim/heat/trial.ts`). Pure.
import { shortName } from '@/features/economy/ui/shop/pickerText';
import type { LadderStep } from '@/features/economy/ui/shop/pickerTypes';
import type { Snapshot } from '@/worker/game/types';
import { boardOf, cablesNow } from '../../sim/alerts/facts';
import { withPart } from '../../sim/heat/trial';
import type * as trialTypes from '../../sim/heat/trial';
import { brokenWhy, caseWhy, partlyWords } from './partsBroken';
import { changesOf } from './partsGain';
import type * as gainTypes from './partsGain';
import { needsOffFirst, rungsFor, staysWhy } from './partsLadder';
import { worthIn } from './partsRank';
import type { PlaceRow } from './partsRows';

export interface Offer {
  spec: string;
  name: string;
  /** One lies in Parts: it costs nothing. */
  owned: boolean;
  /** The price in the shop; null: free (it is owned, or the game is a sandbox). */
  price: number | null;
  /** The player does not have the money for it. */
  poor: boolean;
  better: boolean;
  changes: gainTypes.Change[];
  notes: string[];
  /** The machine with it, for the model of its heat. */
  build: trialTypes.Build;
}

export interface Offers {
  better: Offer[];
  /** The same or lower. */
  rest: Offer[];
  /** Those that do not go in here, and why. */
  hidden: { spec: string; name: string; why: string }[];
  /** Why the part that is there must stay; null: it can come out. */
  stays: string | null;
  /** A server that runs takes only drives, fans and supplies: the player switches it off for this place. (A PC goes off and on by itself.) */
  offFirst: boolean;
}

const upper = (x: string): string => `${x.charAt(0).toUpperCase()}${x.slice(1)}`;

/** The machine with the place empty. */
const without = (s: Snapshot, slot: string): Snapshot => ({
  ...s,
  devices: s.devices.filter((d) => d.slot !== slot),
  slots: s.slots.map((x) => (x.id === slot ? { ...x, deviceId: null } : x)),
});

interface Ask {
  s: Snapshot;
  /** The machine with the place empty. */
  bare: Snapshot;
  row: PlaceRow;
  rate: number | null;
}

function strayNote(n: number): string[] {
  return n === 0 ? [] : [n === 1 ? 'One fan comes off: its spot is gone' : `${n} fans come off: their spots are gone`];
}

/** Does it do more than the part that is there? A dead one is worse than all. */
const isBetter = ({ s, row }: Ask, spec: string): boolean =>
  row.spec === null || row.notes.some((n) => n.tone !== '') || worthIn(s)(spec) > worthIn(s)(row.spec);

function tryRung(a: Ask, rung: LadderStep): Offer | { why: string } {
  const { s, row, bare } = a,
    { specId, state, price = 0, warn, reason } = rung,
    owned = state === 'crate';
  if (state === 'blocked') {
    return { why: upper(reason ?? 'It cannot be bought now') };
  }
  const tight = caseWhy(s, specId);
  if (tight !== null) {
    return { why: tight };
  }
  const done = withPart({ board: boardOf(s), cables: cablesNow(s) }, specId, row.id);
  if (!done.ok) {
    return { why: upper(done.reason) };
  }
  const { stray, ...build } = done,
    broken = brokenWhy(bare, { slot: row.id, spec: specId }, build);
  if (broken !== null) {
    return { why: broken };
  }
  return {
    spec: specId,
    name: shortName(rung.name),
    owned,
    price: owned || s.sandbox ? null : price,
    poor: state === 'poor',
    better: isBetter(a, specId),
    changes: changesOf(s, { slot: row.id, spec: specId, was: row.spec }, a.rate),
    notes: [...partlyWords(bare, specId), ...(warn === undefined ? [] : [warn]), ...strayNote(stray)],
    build,
  };
}

/** What the player has comes first, then what the money is there for; the best one first in each. */
const cost = (o: Offer): number => (o.owned ? 0 : 1 + Number(o.poor));

function sorted(s: Snapshot, offers: readonly Offer[]): Offer[] {
  const worth = worthIn(s);
  return offers.toSorted((a, b) => cost(a) - cost(b) || worth(b.spec) - worth(a.spec));
}

/** `rate`: the jobs a minute that the machine can do now (`fullRate`). */
export function offersAt(s: Snapshot, row: PlaceRow, rate: number | null): Offers {
  const ask: Ask = { s, bare: without(s, row.id), row, rate },
    tried = rungsFor(s, row).map((r) => ({ r, got: tryRung(ask, r) }));
  const offers = sorted(
    s,
    tried.flatMap(({ got }) => ('why' in got ? [] : got)),
  );
  return {
    better: offers.filter((o) => o.better),
    rest: offers.filter((o) => !o.better),
    hidden: tried.flatMap(({ r, got }) =>
      'why' in got ? { spec: r.specId, name: shortName(r.name), why: got.why } : [],
    ),
    stays: staysWhy(s, row),
    offFirst: needsOffFirst(s, row.kind),
  };
}

/** All that the offers depend on, as one text: they are worked out again only when it changes. */
export const offersKey = (s: Snapshot, row: PlaceRow, rate: number | null): string =>
  JSON.stringify([
    row.id,
    rate,
    [s.boardTier, s.caseTier, s.board.burnt, s.os?.spec, s.os?.deviceId, s.level.level, s.sandbox, s.powered],
    s.devices.map((d) => [d.slot, d.spec, d.burnt, d.worn !== undefined, d.requestedClock]),
    s.inventory.map((i) => i.spec),
    s.purchases.map((p) => [p.id, p.price, p.affordable, p.blocked, p.locked?.level]),
    s.cables.filter((c) => c.connected).map((c) => c.id),
    s.storage.map((d) => [d.deviceId, d.pull?.why, d.bay?.pull?.why]),
  ]);
