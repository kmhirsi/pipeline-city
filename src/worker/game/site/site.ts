// The room as the machines share it (docs/SERVER_RACK.md "Names"): what stands in the racks, its power and its air. One file for each part, one optional
// block of the save (`siteSave.ts`) and one part of the snapshot (`typesSite.ts`). `Business.site` is it. The power and the air are in features/site/sim.

import { Climate } from '../../../features/site/sim/climate';
import { SitePower } from '../../../features/site/sim/power';
import { Racks } from './racks';

interface SiteOpts {
  /** How deep the chassis of a server is, mm. */
  depthOf: (machine: number) => number;
  /** The power company has cut the wall. */
  wallCut: () => boolean;
}

export class Site {
  readonly racks: Racks;
  readonly power: SitePower;
  readonly climate = new Climate();

  constructor({ depthOf, wallCut }: SiteOpts) {
    this.racks = new Racks(depthOf);
    this.power = new SitePower(this.racks, wallCut);
  }
}
