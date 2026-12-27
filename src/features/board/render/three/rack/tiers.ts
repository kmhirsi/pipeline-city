// How each tier of a server's parts looks (docs/render/rack.md "The tiers"): the part's `visual` key gives its form, by parameters of the models beside this file.
// A place with no key keeps the model as it was first built. Pure data.
import { allOfKind } from '@/features/board/sim/specs';
import type { DriveLook } from '../driveshapes3d';

/** How the part of one place looks: its `visual` key; none: as the first model; null: the place is empty. */
type Look = string | null | undefined;
/** The parts in a server by their `visual` keys, each list by the part's place. */
export interface ServerParts {
  board?: string | undefined;
  heatsink?: readonly Look[];
  fan?: readonly Look[];
  dimm?: readonly Look[];
  psu?: readonly Look[];
  /** By bay. */
  drive?: readonly Look[];
}
/** The same, as one server keeps them: a part that comes in writes its look here (`Server.wearPart`). */
export type OwnParts = Pick<ServerParts, 'board'> & Record<TierRow, Look[]>;
export type TierRow = Exclude<keyof ServerParts, 'board'>;
export const ownParts = ({
  board,
  heatsink = [],
  fan = [],
  dimm = [],
  psu = [],
  drive = [],
}: ServerParts = {}): OwnParts => ({
  board,
  heatsink: [...heatsink],
  fan: [...fan],
  dimm: [...dimm],
  psu: [...psu],
  drive: [...drive],
});

/** A passive heatsink: how far apart its fins stand and how thick each is (mm), its heat pipes, and whether its foot is a vapour chamber under a closed top. */
export interface SinkForm {
  pitch: number;
  thick: number;
  pipes: readonly (readonly [number, 1 | -1])[];
  chamber: boolean;
}
/** A pipe by its place off the middle (mm), and the end of the base it comes out of. */
const FOUR = [
  [-22, 1],
  [-7, -1],
  [8, 1],
  [23, -1],
] as const;
const SIX = [
  [-30, 1],
  [-18, -1],
  [-6, 1],
  [6, -1],
  [18, 1],
  [30, -1],
] as const;
const PIPED: SinkForm = { pitch: 2.35, thick: 0.6, pipes: FOUR, chamber: false };
const SINKS: Record<string, SinkForm> = {
  // one piece of drawn aluminium: thick fins, wide gaps, nothing that carries the heat along
  'heatsink-server': { pitch: 4.3, thick: 1.3, pipes: [], chamber: false },
  'heatsink-server-2': PIPED,
  'heatsink-server-3': { pitch: 1.8, thick: 0.45, pipes: SIX, chamber: true },
};
export const sinkForm = (visual = ''): SinkForm => SINKS[visual] ?? PIPED;

/** A fan module: the PC fan's grade, a wire guard on its face, two rotors one behind the other that turn against each other. */
interface FanForm {
  tier: 0 | 1;
  guard: boolean;
  twin: boolean;
}
const FAST: FanForm = { tier: 1, guard: false, twin: false };
const FANS: Record<string, FanForm> = {
  'fan-server': { tier: 0, guard: false, twin: false },
  'fan-server-1': { tier: 1, guard: true, twin: false },
  'fan-server-2': { tier: 1, guard: true, twin: true },
};
export const fanForm = (visual = ''): FanForm => FANS[visual] ?? FAST;

/** A supply: the watts on its label; whether its lid is vented over the transformers, as a strong one's is; and the fine one's rear: a honeycomb over its fan in place of the wire guard, a bronze latch. */
interface SupplyForm {
  watts: number;
  vented: boolean;
  fine: boolean;
}
export const supplyForm = (visual = ''): SupplyForm => {
  const watts = allOfKind('psu').find((s) => s.visual === visual)?.watts ?? 800;
  return { watts, vented: watts >= 1000, fine: visual === 'psu-server-3' };
};

/** The second board is black, has no chipset and one controller chip, more regulators, and sockets for cables that carry its lanes. */
export const secondBoard = (visual = ''): boolean => visual === 'board-server-2';

/** Is it a drive with the processor's own lanes: its caddy has an orange tab, and it stands in a thick metal tray with ribs, as it runs hot. */
export const isFastDrive = (visual = ''): boolean => visual === 'nvme-server';

/** What the tab of a caddy's lever is painted with: the orange of a fast drive, the gold of one that is made to last, else the server's own. */
export type CaddyTone = 'fast' | 'gold' | 'plain';
export const caddyTone = (visual = ''): CaddyTone => {
  if (isFastDrive(visual)) {
    return 'fast';
  }
  return visual === 'ssd-shell' ? 'gold' : 'plain';
};

/** The drive in a caddy: with platters or not, and what its label says. */
export const driveForm = (visual = ''): { hdd: boolean; label: DriveLook } => {
  const s = allOfKind('storage').find((d) => d.visual === visual);
  return s
    ? {
        hdd: visual === 'hdd-server',
        label: { name: s.name, capacityBytes: s.capacityBytes, ...(s.maker && { maker: s.maker }) },
      }
    : { hdd: false, label: { name: 'Enterprise SSD', capacityBytes: 960e9 } };
};
