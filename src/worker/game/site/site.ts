// The room as the machines share it (docs/SERVER_RACK.md "Names"): what stands in the racks. One file for each part, one optional block of the save and
// one part of the snapshot (`typesSite.ts`). `Business.site` is it. The room's power and its air join here as `power` and `climate`.

import { Racks } from './racks';

export class Site {
  readonly racks: Racks;

  constructor(depthOf: (machine: number) => number) {
    this.racks = new Racks(depthOf);
  }
}
