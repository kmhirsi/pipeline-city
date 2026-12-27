// When the battery supply of a rack beeps: it carries its load on its cells. A few times at first, then seldom, and often again when the cells are nearly empty
// (`MIX.batteryBeep`). Real seconds, so a fast game does not beep more. Pure: the director asks with each snapshot, and none comes while the clock stands.
import type { Snapshot } from '../../worker/protocol';
import { MIX } from './mixTokens';

type Batteries = readonly Pick<Snapshot['site']['power']['batteries'][number], 'mode' | 'charge'>[];

/** Asked at `now` (s): is it time for a beep? */
export function createBatteryBeep(): (batteries: Batteries, now: number) => boolean {
  const { firstS, firstCount, restS, lowS, lowCharge } = MIX.batteryBeep;
  let last: number | null = null,
    count = 0;
  return (batteries, now) => {
    const at = batteries.filter((b) => b.mode === 'battery').map((b) => b.charge);
    if (at.length === 0) {
      last = null;
      count = 0;
      return false;
    }
    const usual = count < firstCount ? firstS : restS,
      wait = Math.min(...at) < lowCharge ? lowS : usual;
    if (last !== null && now - last < wait) {
      return false;
    }
    last = now;
    count++;
    return true;
  };
}
