// What the machine in view says to a part that the player has not bought yet: its place, its regulator, its supply, its power leads. Pure: a new part goes into a free
// place of its kind, or else in place of the first one, as the player would fit it. A PC and a server answer by the rules of `install` (`board/sim/boardEdit.ts`).
import { boardSlots } from '@/features/board/sim/board';
import { vrmRatioOf } from '@/features/board/sim/compat';
import { slotAccepts, slotRefusal } from '@/features/board/sim/slotFit';
import * as boardSim from '@/features/board/sim/specs';
import type { Snapshot } from '@/worker/game/game';
import { coresUsed } from './facts';

export interface FitLine {
  ok: boolean;
  /** Not good, but it runs: the part stays in the list of those that work. */
  works?: true;
  label: string;
  text: string;
  /** The words for a tile, where the label alone does not say what is wrong. */
  short?: string;
}

type Machine = Pick<Snapshot, 'devices' | 'slots' | 'boardTier' | 'caseTier' | 'os'>;
type Spec = boardSim.DeviceSpec;

const PLACE = 'Place';
const REGULATOR = 'Board regulator';

/** The places of the machine that take the part: of its type and size, and wide enough. */
export function placesFor(s: Machine, spec: Spec): Machine['slots'] {
  const rules = boardSlots({ tier: s.boardTier, caseTier: s.caseTier, nextId: 1, devices: [] });
  return s.slots.filter((x) => {
    const rule = rules.find((r) => r.id === x.id);
    return (
      slotAccepts(x.type, spec.slot) &&
      (x.size === undefined || !('size' in spec) || spec.size === x.size) &&
      (rule === undefined || slotRefusal(rule, spec) === null)
    );
  });
}

/** The parts that stay when this one goes in. */
function others(s: Machine, spec: Spec, places: Machine['slots']): Spec[] {
  const free = places.some((x) => x.deviceId === null),
    out = free ? undefined : s.devices.find((d) => d.kind === spec.kind && !d.burnt);
  return s.devices.filter((d) => d !== out && !d.burnt).flatMap((d) => boardSim.getSpec(d.spec) ?? []);
}
function regulatorLine(s: Machine, spec: Spec, rest: Spec[]): FitLine[] {
  if (spec.kind !== 'cpu') {
    return [];
  }
  // (two processors of a server share one regulator)
  const all = [spec, ...rest].reduce((sum, x) => sum + (x.kind === 'cpu' ? vrmRatioOf(s.boardTier, x) : 0), 0),
    load = Math.round(all * 100);
  return [{ ok: load <= 100, label: REGULATOR, text: `${load}% loaded` }];
}

/** An older system leaves cores asleep: the part works, and does less than its price. */
function coresLine(s: Machine, spec: Spec): FitLine[] {
  const cores = spec.kind === 'cpu' ? (spec.cores ?? 1) : 1,
    used = coresUsed(cores, s.os?.tier ?? 0);
  return used === cores
    ? []
    : [
        {
          ok: false,
          works: true,
          label: 'Cores at work',
          text: `${used} of ${cores} with your OS`,
          short: `Uses ${used} of ${cores} cores`,
        },
      ];
}

/** A card beside another one of its kind: most boards give all the jobs to the first, so the player takes the old one out, or buys a board where two share. */
function cardsLine(s: Machine, spec: Spec, rest: Spec[]): FitLine[] {
  const board = boardSim.BOARD_TIERS[s.boardTier],
    cards = 1 + rest.filter((x) => x.kind === spec.kind).length,
    used = board === undefined ? cards : Math.min(cards, boardSim.cardsAtWork(board));
  return (spec.kind !== 'gpu' && spec.kind !== 'npu') || used === cards
    ? []
    : [
        {
          ok: false,
          works: true,
          label: 'Cards at work',
          text: `${used} of ${cards} on this board`,
          short: `Uses ${used} of ${cards} cards`,
        },
      ];
}

function supplyLine(s: Machine, parts: Spec[]): FitLine[] {
  const watts = parts.reduce((sum, x) => sum + (x.kind === 'psu' ? x.watts : 0), 0),
    own = boardSim.BOARD_TIERS[s.boardTier]?.ownW ?? 0,
    need = Math.round(parts.reduce((sum, x) => sum + (x.kind === 'psu' ? 0 : x.loadW), own));
  return watts === 0 ? [] : [{ ok: need <= watts, label: 'Power supply', text: `${need} of ${watts} W` }];
}

function leadsLine(s: Machine, spec: Spec, rest: Spec[]): FitLine[] {
  if (spec.kind !== 'gpu' && spec.kind !== 'npu') {
    return [];
  }
  const psu = rest.find((x) => x.kind === 'psu'),
    have = boardSim.CASE_TIERS[s.caseTier]?.rack?.pcieLeads ?? psu?.pcieLeads ?? 0,
    own = boardSim.cardLeads(spec),
    need = rest.reduce((sum, x) => sum + (x.kind === 'gpu' || x.kind === 'npu' ? boardSim.cardLeads(x) : 0), own);
  return own === 0
    ? [{ ok: true, label: 'Power leads', text: 'needs none' }]
    : [{ ok: need <= have, label: 'Power leads', text: `${need} of ${have}` }];
}

/** Every answer of the machine, or none for what is no part of it (a case, a plan). */
export function fitLines(s: Machine, specId: string): FitLine[] {
  const spec = boardSim.getSpec(specId);
  if (spec === undefined) {
    return [];
  }
  // (a radiator's place comes with the pump, so the warning on its tile speaks of it)
  const places = placesFor(s, spec),
    place = places.length > 0 || spec.kind === 'radiator',
    rest = others(s, spec, places);
  return [
    ...(place ? [] : [{ ok: false, label: PLACE, text: 'none for it in this machine' }]),
    ...coresLine(s, spec),
    ...cardsLine(s, spec, rest),
    ...regulatorLine(s, spec, rest),
    ...supplyLine(s, [spec, ...rest]),
    ...leadsLine(s, spec, rest),
  ];
}

export const fits = (s: Machine, specId: string): boolean => fitLines(s, specId).every((x) => x.ok || x.works === true);

/** The kind of part that must be better before this one works here: a board with a place for it and a regulator that feeds it, then the supply. Null: it works as it is. */
export function carrierOf(s: Machine, specId: string): 'board' | 'psu' | null {
  const no = fitLines(s, specId).filter((x) => !x.ok && x.works !== true);
  if (no.length === 0) {
    return null;
  }
  return no.some((x) => x.label === PLACE || x.label === REGULATOR) ? 'board' : 'psu';
}
