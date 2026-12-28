// The machine of a snapshot, as the sim's rules read it: its board and its cables. The game's page and Build my PC's stage both have a snapshot. Pure.
import type { Snapshot } from '@/worker/game/types';
import { isServer } from '../board';
import type * as boardTypes from '../board';
import type { Cables } from '../cableList';

export const boardOf = (s: Pick<Snapshot, 'boardTier' | 'caseTier' | 'devices' | 'board'>): boardTypes.Board => ({
  tier: s.boardTier,
  caseTier: s.caseTier,
  nextId: 0,
  devices: s.devices.map((d) => ({
    id: d.id,
    spec: d.spec,
    slot: d.slot,
    ...(d.requestedClock === null ? {} : { clock: d.requestedClock }),
    ...(d.burnt ? { burnt: true } : {}),
    // (how far a part is worn changes with each tick: `serverRun.ts` says it, and here it only tells a worn-out part from a burnt one)
    ...(d.burnt && d.worn !== undefined ? { worn: 1 } : {}),
  })),
  ...(s.board.burnt ? { burnt: true } : {}),
});

export const cablesNow = (s: Pick<Snapshot, 'cables'>): Cables =>
  Object.fromEntries(s.cables.map((c) => [c.id, c.connected]));

/** Why a machine that starts has no link (`computeLink`): it comes by itself. */
export const STARTS = 'the OS is starting';

/** The tier of the OS that uses the drive it is on and no other: a second drive gives it no room. */
export const ONE_DRIVE_OS = 1;

/** Is this machine a server? */
export const atServer = (s: Pick<Snapshot, 'boardTier'>): boolean => isServer({ tier: s.boardTier });
