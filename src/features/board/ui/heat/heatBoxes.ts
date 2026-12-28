// The box of each machine in the Airflow overlay, from the short account that every machine sends: one box for a PC, one for a rack. Pure.
import { caseOf } from '@/app/pcId';
import { machineWord } from '@/core/ui/logicMachine';
import type { MachineHeat } from '../../sim/heat/types';
import type { MachineSummary } from '@/worker/protocol';

/** The whole text; the name with its word and temperature; or the name and the temperature alone. */
type BoxSize = 'full' | 'plate' | 'chip';

export interface HeatBox {
  key: string;
  /** The world id it stands at. */
  at: string;
  /** Where on it: over a case or a rack, beside a server in its rack. */
  side: 'over' | 'beside';
  /** The hot part, for the line to it: only the machine in view has its parts in the picture. */
  part: string | null;
  name: string;
  /** The machine a click goes to. */
  machine: number;
  inView: boolean;
  size: BoxSize;
  heat: MachineHeat | null;
  /** How the machine is and how many warnings it has, for the Status overlay. */
  status: { word: string; warnings: number };
}

/** So many boxes at most have their whole text: with many machines the hottest speak. */
const OPEN = 4;
/** With more machines than this a cool one is a name and a number. */
const FEW = 4;

const RANK = { bad: 0, warn: 1, ok: 3 } as const;
/** The hot machines first, then one with a fault that no part feels yet, then the one in view. */
function rankOf({ heat, inView }: Pick<HeatBox, 'heat' | 'inView'>): number {
  const { tone = 'ok', advice = null } = heat ?? {};
  if (tone !== 'ok') {
    return RANK[tone];
  } else if (advice) {
    return 2;
  }
  return inView ? 2.5 : RANK.ok;
}

interface Fleet {
  inView: number;
  machines: readonly MachineSummary[];
}

type Unsized = Omit<HeatBox, 'size'>;

/** The box of a machine, with what is not as in a PC that stands alone. */
function boxOf(m: MachineSummary, inView: number, over: Pick<Unsized, 'at'> & Partial<Unsized>): Unsized {
  const own = m.id === inView;
  return {
    key: `m${m.id}`,
    part: own ? (m.heat?.id ?? null) : null,
    name: m.name,
    machine: m.id,
    inView: own,
    heat: m.heat ?? null,
    status: { word: machineWord(m).word, warnings: m.warnings.length },
    side: 'over',
    ...over,
  };
}

const nearness = ({ heat }: MachineSummary): number => (heat ? heat.tempC / heat.limitC - RANK[heat.tone] : -Infinity);

/** The machine that speaks for a rack: its hottest one that runs, else its first. */
function speaker(list: readonly MachineSummary[]): MachineSummary | undefined {
  return list.toSorted((a, b) => nearness(b) - nearness(a))[0];
}

/** The most pressing first; the first few of those that have something to say have their whole text, the others are `quiet`. */
const sized = (boxes: readonly Unsized[], quiet: BoxSize): HeatBox[] =>
  boxes
    .toSorted((a, b) => rankOf(a) - rankOf(b) || a.machine - b.machine)
    .map((b, k): HeatBox => Object.assign(b, { size: k < OPEN && rankOf(b) < RANK.ok ? ('full' as const) : quiet }));

/** The racks that these machines stand in. */
const racksOf = (machines: readonly MachineSummary[]): string[] => [
  ...new Set(machines.flatMap(({ rack }) => (rack ? [rack.id] : []))),
];

/** The room: a box over each PC, and one over each rack for its hottest server. */
export function roomBoxes({ inView, machines }: Fleet): HeatBox[] {
  const pcs = machines
    .filter((m) => m.kind === 'pc' && m.place !== null)
    .map((m) => boxOf(m, inView, { at: m.id === inView ? 'case' : caseOf(m.id) }));
  const racks = racksOf(machines).flatMap((id) => {
    const own = machines.filter((m) => m.rack?.id === id),
      hot = speaker(own);
    return hot
      ? [
          boxOf(hot, inView, {
            key: `rack.${id}`,
            at: `rack.${id}`,
            // (its parts are behind its front)
            part: null,
            inView: own.some((m) => m.id === inView),
            name: own.length > 1 ? `${hot.name}, hottest of ${own.length}` : hot.name,
          }),
        ]
      : [];
  });
  return sized([...pcs, ...racks], pcs.length + racks.length > FEW ? 'chip' : 'plate');
}

/** At a rack: a chip beside each server, and the whole text for the hottest one. */
export function rackBoxes({ inView, machines }: Fleet): HeatBox[] {
  const servers = machines.flatMap((m) => (m.rack ? [{ m, rack: m.rack }] : [])),
    hot = new Set(racksOf(machines).map((id) => speaker(machines.filter((m) => m.rack?.id === id))?.id));
  return sized(
    servers.map(({ m, rack }) =>
      boxOf(m, inView, {
        at: `rack.${rack.id}.u${rack.unit}`,
        side: 'beside',
        part: null,
        inView: hot.has(m.id),
      }),
    ),
    'chip',
  );
}

/** What the boxes show, as one text. */
export const boxesKey = (boxes: readonly HeatBox[]): string => JSON.stringify(boxes);
