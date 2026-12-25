// The fan spots after a patch (machine3d.ts, `patch`): their drop boxes follow the fans and the heatsinks that came or went.
import { hostFanPicks, mountFanPicks } from './fan-picks';
import { freeBox } from './swap';
import type { MachineParts, Snapshot } from './types';

/** The free fan spots, after a host or a fan came or went: the heatsinks' made again, the case mounts' as each is taken or freed. */
export function refreshFanPicks(m: MachineParts, s: Snapshot): void {
  const filled = new Set(s.devices.map((d) => d.slot));
  for (const [id, o] of m.picks) {
    if (/\.fan\d+$/u.test(id)) {
      freeBox(o);
      m.picks.delete(id);
    }
  }
  mountFanPicks(m, filled);
  hostFanPicks(m, s, filled);
}
