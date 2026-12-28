// The PCs in the room (held.ts): each has a machine of its own (`Machine3D`). The one in focus is live (`held.machine`); each other one stands still,
// built from its last snapshot. The layout is one for the page and is the focused PC's: the room, whose desk follows the first PC's case, is read
// and built at that one's (`atDesk`).
import { HOME } from '@/core/render/three/stand';
import type * as standTypes from '@/core/render/three/stand';
import type { Program } from '@/core/render/three/compile';
import type { LensRoom } from '@/features/network/render/lens/places';
import type { Snapshot } from '@/worker/protocol';
import type { Chips3D } from '../chips3d';
import type { Machine3D } from '../machine3d';
import type { roomAt } from './build';
import type { Held } from './held';
import { placeId } from './places';
import { atTiers } from './tiers';

type Stand = standTypes.Stand;

/** The tiers a PC stands at, and their key. */
export type At = ReturnType<typeof roomAt>;

/** A PC that is not in focus: its machine, the snapshot it shows with its key (`machineKey`) and tiers, and its own live dies, which rest. */
export interface StillPc {
  id: number;
  m: Machine3D;
  s: Snapshot;
  key: string;
  at: At;
  chips: Chips3D;
  /** It did something since `s`: the sim is asked for its snapshot again (`pcask.ts`). */
  stale?: boolean;
  askedAt?: number;
}

/** A PC that does not stand yet: `asked`, its snapshot is on its way; then its machine is built beside what stands, and links its programs (`pcbuild.ts`). */
export interface ComingPc {
  id: number;
  state: 'asked' | 'builds' | 'links' | 'built' | 'failed' | 'dropped';
  pc: StillPc | null;
  programs: Program[];
}

/** Where the PC in focus stands (world), with its turn: `HOME` on the desk. The layout's points are read from there. */
export const spotOf = ({ machine }: Pick<Held, 'machine'>): Readonly<Stand> => machine?.spot.at ?? HOME;

/** The machines that stand: the one in focus, then the others. */
export const machinesOf = ({ machine, others }: Pick<Held, 'machine' | 'others'>): Machine3D[] => [
  ...(machine ? [machine] : []),
  ...others.map(({ m }) => m),
];

/** The PC `id`, when it stands still. */
export const stillOf = ({ others }: Pick<Held, 'others'>, id: number | null): StillPc | null =>
  others.find((pc) => pc.id === id) ?? null;

/** Is a new board or case, a game or the other PC built between the frames now? */
export const buildsAside = ({ build, game, coming }: Pick<Held, 'build' | 'game' | 'coming'>): boolean =>
  build !== null || game !== null || (coming !== null && coming.state !== 'failed');

/** Is the PC in focus the one on the desk, whose case the room follows? */
export const deskFocused = ({ focus }: Pick<Held, 'focus'>): boolean => placeId(focus) === 'desk';

/** Runs `fn` with the layout at the desk PC's tiers: what reads the desk, the monitor or the router's shelf. */
export const atDesk = <T>({ desk }: Pick<Held, 'desk'>, fn: () => T): T => atTiers(desk, fn);

/** The room as a lens on the PC in focus reads it. */
export const lensRoom = (held: Held): LensRoom => ({
  atDesk: (fn) => atDesk(held, fn),
  lan: deskFocused(held) ? null : (held.lines?.line.lan ?? null),
});
