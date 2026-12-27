// The room's own state in the business (`Business.site`): what no machine owns (SITE.md). The rack's gear joins it as `rack` (docs/SERVER_RACK.md).

import { Climate } from './climate';
import { SitePower } from './power';
import type { Place } from './types';

export class Site {
  readonly power = new SitePower();
  readonly climate = new Climate();
  /** The machines that stand at the back wall, by id: the full rack writes them. Every other one is at the desk. */
  readonly atWall = new Set<number>();

  placeOf(machine: number): Place {
    return this.atWall.has(machine) ? 'wall' : 'desk';
  }
}
