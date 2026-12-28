// How full the uplink of each switch was lately, and whether clients wait for it. Meters of this session: not saved, and nothing in the game follows them.

import type { Game } from '@/worker/game/game';
import { smallId } from '@/worker/game/site/smallSwitch';
import { switchText } from './switches';
import { uplinkHop } from './traffic';
import type * as trafficTypes from './traffic';

/** The meters follow the cable over about this many ticks. */
const METER_TICKS = 40;
/** The uplink counts as full from this part of the time on, and no longer under the second one. */
const FULL_FROM = 0.5;
const FULL_TO = 0.2;

export interface UplinkMeter {
  /** The part of its speed in use, 0 to 1, each way. */
  down: number;
  up: number;
  /** The part of the time in which it held clients back. */
  tight: number;
  full: boolean;
}

const fresh = (): UplinkMeter => ({ down: 0, up: 0, tight: 0, full: false });
const follow = (was: number, now: number): number => was + (now - was) / METER_TICKS;
const partOf = (hop: trafficTypes.Hop | undefined): number => (hop && hop.mbps > 0 ? hop.used / hop.mbps : 0);

export class UplinkMeters {
  private readonly meters = new Map<number, UplinkMeter>();

  of(sw: number): UplinkMeter {
    return this.meters.get(sw) ?? fresh();
  }

  tick(first: Game, traffic: trafficTypes.Traffic | null): void {
    const { racks, small } = first.biz.site;
    const inRacks = racks.list.flatMap(({ id: rack, gear }) =>
      gear.filter((g) => g.kind === 'switch').map(({ id }) => ({ id, rack, shelf: null })),
    );
    for (const sw of [...inRacks, ...[...small.at].map((shelf) => ({ id: smallId(shelf), rack: null, shelf }))]) {
      const [down, up] = [traffic?.hops.get(uplinkHop(sw.id, 'down')), traffic?.hops.get(uplinkHop(sw.id, 'up'))];
      const m = this.meters.get(sw.id) ?? fresh();
      const held = (down?.held ?? 0) + (up?.held ?? 0) > 0;
      m.down = follow(m.down, partOf(down));
      m.up = follow(m.up, partOf(up));
      m.tight = follow(m.tight, held ? 1 : 0);
      if (!m.full && m.tight > FULL_FROM) {
        first.note('net', `the uplink of the ${switchText(sw)} is full: clients wait for it`);
      }
      m.full = m.tight > (m.full ? FULL_TO : FULL_FROM);
      this.meters.set(sw.id, m);
    }
  }
}
