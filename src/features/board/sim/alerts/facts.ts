// The machine of a snapshot, as the sim's rules read it: its board and its cables. The game's page and Build my PC's stage both have a snapshot. Pure.
import type { Snapshot } from '@/worker/game/types';
import type { Board } from '../board';
import type { Cables } from '../cableList';

export const boardOf = (s: Pick<Snapshot, 'boardTier' | 'caseTier' | 'devices' | 'board'>): Board => ({
  tier: s.boardTier,
  caseTier: s.caseTier,
  nextId: 0,
  devices: s.devices.map((d) => ({
    id: d.id,
    spec: d.spec,
    slot: d.slot,
    ...(d.requestedClock === null ? {} : { clock: d.requestedClock }),
    ...(d.burnt ? { burnt: true } : {}),
  })),
  ...(s.board.burnt ? { burnt: true } : {}),
});

export const cablesNow = (s: Pick<Snapshot, 'cables'>): Cables =>
  Object.fromEntries(s.cables.map((c) => [c.id, c.connected]));
