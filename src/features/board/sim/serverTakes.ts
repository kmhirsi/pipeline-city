// What a server takes, of its own parts and of the PC's: asked of its slots, so that the shop and the slots never disagree (docs/SERVER_RACK.md). Pure.
import { boardSlots } from './board';
import { slotRefusal } from './slotFit';
import { BOARD_TIERS, DEEP_CHASSIS, specList } from './specs';
import type * as specsTypes from './specs';

/** The boards of a server, tier by tier. */
export const SERVER_BOARDS = BOARD_TIERS.filter((b) => b.server === true);

/** Does some server take this part: one of the boards, in the chassis with room for long cards? */
export const serverTakes = (spec: specsTypes.DeviceSpec): boolean =>
  SERVER_BOARDS.some(({ tier }) =>
    boardSlots({ tier, caseTier: DEEP_CHASSIS, nextId: 1, devices: [] }).some((s) => slotRefusal(s, spec) === null),
  );

/** The parts of one kind that a server takes, ordered by tier, then by price: the PC's and its own. */
export const serverSpecsOfKind = (kind: specsTypes.DeviceKind): specsTypes.DeviceSpec[] =>
  specList.filter((s) => s.kind === kind && serverTakes(s)).toSorted((a, b) => a.tier - b.tier || a.price - b.price);
