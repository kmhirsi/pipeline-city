// The MMU's page-walk cache: the last valid level 1 entry a table walk read. A walk that needs the same one again reads only the level 2 table. It is emptied with the TLB.

import { PteBit } from '@/core/sim/memmap';

export class WalkCache {
  /** The last `read` went to the table. */
  fresh = false;
  private at = -1;
  private entry = 0;

  /** The level 1 entry at physical address `at`, whose word in RAM is `word`. */
  read(at: number, word: number): number {
    this.fresh = at !== this.at;
    if (!this.fresh) {
      return this.entry;
    }
    if (word & PteBit.Valid) {
      this.at = at;
      this.entry = word;
    }
    return word;
  }

  clear(): void {
    this.at = -1;
  }
}
