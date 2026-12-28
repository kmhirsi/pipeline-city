// Game feature: what the main thread sees of a server's bays and drive sets (../STORAGE.md "The snapshot"). A PC adds only what a drive with files of clients would lose. Every export is a `Game` method
// (see game.ts).

import { deviceSpec, isServer } from '@/features/board/sim';
import type * as boardSimTypes from '@/features/board/sim';
import type { Game } from '@/worker/game/game';
import type { BaySnap, DriveSetSnap, StorageSnap } from '@/worker/game/types';
import { setLabel } from './driveSet';
import type * as driveSetTypes from './driveSet';

type Dev = boardSimTypes.InstalledDevice;

/** How a drive in a bay does, for its light: the worst first. */
function stateOf(d: Dev, part: { fits: boolean; built: number }): BaySnap['state'] {
  if (d.burnt === true) {
    return 'dead';
  }
  if (!part.fits) {
    return 'unfit';
  }
  if (part.built < 1) {
    return 'rebuilding';
  }
  return d.worn === undefined ? 'ok' : 'worn';
}

function memberSnap(g: Game, set: driveSetTypes.DriveSet, d: Dev): BaySnap {
  const m = set.disk.members[set.bays.indexOf(d.slot)],
    fits = m !== undefined && m.disk !== null,
    built = fits ? m.built / set.disk.depth : 0;
  return { role: 'member', set: set.id, state: stateOf(d, { fits, built }), built, pull: g.pullOf(d) };
}

/** What a drive in a bay of a server is: a single drive, a spare, or one of a set, whose traffic it shares. */
export function baySnap(
  this: Game,
  d: Dev,
): Pick<StorageSnap, 'bay' | 'pull'> & Partial<Pick<StorageSnap, 'busy' | 'bytesRead'>> {
  if (deviceSpec(d).kind !== 'storage') {
    return {};
  }
  if (!isServer(this.board)) {
    const pull = this.pullOf(d);
    return pull.loses === null ? {} : { pull };
  }
  const set = this.setOfBay(d.slot);
  if (set?.id === d.id) {
    return {}; // (the set itself: it is in no bay)
  }
  if (!set) {
    const role = this.spareBays.includes(d.slot) ? 'spare' : 'loose';
    return { bay: { role, state: stateOf(d, { fits: true, built: 1 }), built: 1, pull: this.pullOf(d) } };
  }
  const bay = memberSnap(this, set, d),
    works = bay.state !== 'dead' && bay.state !== 'unfit',
    port = this.ports.find((p) => p.name === set.port);
  return {
    bay,
    busy: works && port?.isBusy === true,
    bytesRead: works ? Math.floor(set.disk.bytesRead / set.bays.length) : 0,
  };
}

/** The drive sets and the spare bays; nothing without them. */
export function driveSetSnaps(this: Game): { driveSets?: DriveSetSnap[]; spareBays?: string[] } {
  return {
    ...(this.driveSets.length > 0
      ? {
          driveSets: this.driveSets.map((set) => ({
            id: set.id,
            kind: set.kind,
            name: setLabel(set),
            state: set.disk.state,
            rebuilt: set.disk.rebuilt,
            port: set.port,
            bays: [...set.bays],
            capacityBytes: set.disk.capacityBytes,
            readRate: set.disk.readRate,
            hasOs: this.os?.deviceId === set.id,
          })),
        }
      : {}),
    ...(this.spareBays.length > 0 ? { spareBays: [...this.spareBays] } : {}),
  };
}
