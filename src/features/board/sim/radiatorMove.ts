// The radiator on the other side of the case: may it go there, and the board with it there. The fans stay on their mounts. Pure.
import { fittedRadiator, isServer, radiatorSlot, sideMounts } from './board';
import type * as boardTypes from './board';
import { CASE_TIERS } from './specs';

/** The other side of the case. */
export const otherSide = (side: boardTypes.RadiatorSide): boardTypes.RadiatorSide =>
  side === 'front' ? 'top' : 'front';

/** Why the radiator cannot go to this side, or null. */
export function sideRefusal(board: boardTypes.Board, side: boardTypes.RadiatorSide): string | null {
  const rad = fittedRadiator(board),
    name = CASE_TIERS[board.caseTier]?.name ?? 'case';
  if (isServer(board)) {
    return 'A rack chassis has no place for a radiator.';
  }
  if (sideMounts(board.caseTier, side).length === 0) {
    const other = CASE_TIERS.find((c) => c.rack === undefined && sideMounts(c.tier, side).length > 0);
    return `The ${name} has no fan mounts at the ${side}.${other ? ` The ${other.name} has them.` : ''}`;
  }
  if (!rad) {
    return 'No radiator is fitted.';
  }
  return rad.side === side ? `It is at the ${side} already.` : null;
}

/** The same machine with its radiator on this side. */
export const withRadiatorAt = (board: boardTypes.Board, side: boardTypes.RadiatorSide): boardTypes.Board => {
  const rad = fittedRadiator(board);
  return {
    ...board,
    devices: board.devices.map((d) => (d.id === rad?.dev.id ? { ...d, slot: radiatorSlot(side) } : d)),
  };
};
