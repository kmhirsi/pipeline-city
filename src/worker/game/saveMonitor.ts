// The v5 -> v6 step of a save: the monitor stopped being a part the player owns (src/worker/SAVE.md "Migration 5 to 6").
// `boardFromJson` puts the desk's own monitor on a board that has none, so this step only takes the old ones out and pays for them.

import type { SaveV5, SaveV6 } from './saveTypes';

/** What each old monitor sold for: 80% of its last price (display0 was a free starter part, display1 cost $2500). */
const MONITOR_REFUND: Readonly<Record<string, number>> = { display0: 8, display1: 2000 };

/** The part of a save's list entry this step reads: the save is not checked yet. */
interface SavedPart {
  spec?: unknown;
  burnt?: unknown;
}

const isMonitor = (p: SavedPart): boolean => typeof p.spec === 'string' && Object.hasOwn(MONITOR_REFUND, p.spec);

const refundOf = (p: SavedPart): number => (typeof p.spec === 'string' ? (MONITOR_REFUND[p.spec] ?? 0) : 0);

/**
 * Take every monitor out of a save, with its cord's plug and its milestone. A spare is paid back at the sell price, and so is the fitted one if the
 * player bought it (`display1`) and it works; the starter monitor on the desk is only exchanged.
 */
export function withoutMonitors(s: SaveV5): SaveV6 {
  const fitted = s.board.devices.filter((d) => d.spec === 'display1' && d.burnt !== true),
    spares = s.inventory.filter((i) => isMonitor(i));
  const refund = [...fitted, ...spares].reduce((sum, p) => sum + refundOf(p), 0);
  const { monmains: cord, ...cables } = s.cables;
  const { monitorInstalled: _, ...progress } = s.progress;
  return {
    ...s,
    version: 6,
    money: s.money + refund,
    board: { ...s.board, devices: s.board.devices.filter((d) => !isMonitor(d)) },
    inventory: s.inventory.filter((i) => !isMonitor(i)),
    cables,
    // (the milestone waited for both cords: with the monitor's gone, the PC's is enough)
    progress:
      progress.mainsConnected || cord !== false || cables['pcmains'] !== true
        ? progress
        : { ...progress, mainsConnected: true },
  };
}
