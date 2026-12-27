// Which tier of each part stands in a server, and how another one takes its place (docs/render/rack.md "The tiers"): the hands change a part while it is out of the
// server, so nobody sees the models change. What is not built yet takes the new tier when it is.
import type * as hotswapTypes from './hotswap';
import type * as insideTypes from './inside';
import type * as kitTypes from './kit';
import { COUNTS } from './poses';
import type { ServerParts } from './tiers';

/** The parts that come in tiers, by the rows of the hands (`handparts.ts`). */
export const TIERED = ['heatsink', 'fan', 'dimm', 'psu', 'caddy'] as const;
export type Tiered = (typeof TIERED)[number];

type Looks = (string | undefined)[];
/** The tier in each place, by its `visual` key. */
interface Tiers extends ServerParts {
  heatsink: Looks;
  fan: Looks;
  dimm: Looks;
  psu: Looks;
  drive: Looks;
}
/** What stands in the server now. */
interface Stands {
  inside: insideTypes.Inside | null;
  swap: hotswapTypes.HotSwap;
  L: kitTypes.Looks;
}

const listOf = (n: number, from: readonly (string | undefined)[] = []): Looks =>
  Array.from({ length: n }, (_, k) => from[k]);

export class PartWear {
  /** One object for good: the builders read it when they build. */
  readonly tiers: Tiers;
  /** Changes that came while the inside was on its way. */
  private owed: [row: Tiered, k: number][] = [];

  constructor(parts: ServerParts = {}) {
    this.tiers = {
      board: parts.board,
      heatsink: listOf(COUNTS.heatsink, parts.heatsink),
      fan: listOf(COUNTS.fan, parts.fan),
      dimm: listOf(COUNTS.dimm, parts.dimm),
      psu: listOf(COUNTS.psu, parts.psu),
      drive: listOf(COUNTS.caddy, parts.drive),
    };
  }

  /** The tier in one place. Returns whether it is another one. */
  set(row: Tiered, k: number, visual: string | undefined): boolean {
    const list = this.tiers[row === 'caddy' ? 'drive' : row];
    if (list[k] === visual) {
      return false;
    }
    list[k] = visual;
    return true;
  }

  /** Another board. Returns whether it is another one. */
  board(visual: string | undefined, { inside, d, L }: Pick<Stands, 'inside' | 'L'> & { d: number }): boolean {
    if (visual === this.tiers.board) {
      return false;
    }
    this.tiers.board = visual;
    inside?.reboard({ d, visual }, L);
    return true;
  }

  /** The models follow the tier in one place. `building`: the inside is on its way. */
  fit([row, k]: readonly [Tiered, number], { inside, swap, L }: Stands, building = false): void {
    if (row === 'caddy') {
      swap.wearDrive(k);
    } else if (row === 'psu') {
      swap.wearSupply(k === 0 ? 0 : 1);
    } else if (inside) {
      inside.refit(row, k, { L, visual: this.tiers[row][k] });
      if (row === 'fan') {
        swap.lights.fansAt(inside.parts.fan.map((f) => f.lamp));
      }
    } else if (building) {
      this.owed.push([row, k]);
    }
  }

  /** The inside is built: the changes that waited for it. */
  settle(on: Stands): void {
    const { owed } = this;
    this.owed = [];
    for (const one of owed) {
      this.fit(one, on);
    }
  }
}
