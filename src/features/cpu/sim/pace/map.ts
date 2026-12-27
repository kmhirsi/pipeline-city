// All timing maps of a business (table.ts), one for each kind of hardware.

import { PaceTable } from './table';

/** The tables of a business, by processor and memory. */
export class PaceMap {
  private readonly tables = new Map<string, PaceTable>();

  table(hardware: string): PaceTable {
    let t = this.tables.get(hardware);
    if (t === undefined) {
      t = new PaceTable();
      this.tables.set(hardware, t);
    }
    return t;
  }
}
