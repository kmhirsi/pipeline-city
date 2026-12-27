// The floor of a server processor's die (features/cpu/SOCKETS.md, DIE.md): the core tiles stand in two columns, with the large shared cache between them. A ring runs
// up one side of the cache and down the other: each core has a stop on its own side. The system bus under them joins the ring to the memory controller, the devices
// and the link to the other socket.

import * as cpufloor from './cpufloor';
import type { Block, Rect } from './cpuplan';
import * as planring from './planring';
import type { L } from './plantypes';

/** The ring's two sides: west of the cache and east of it. Tile `k` has its stop on side `k % 2`. */
export const RING_SIDES = ['ring0', 'ring1'] as const;
/** The ring stop of tile `k`. */
export const ringOf = (k: number): string => RING_SIDES[k % 2 === 0 ? 0 : 1];
/** The tallest a server's core tile is laid out at: its cell is less flat than a PC tile's. */
export const SERVER_TILE_H = 1100;
/** The size of the names in a server's core tile: the tiles are small, and every block still has its name. A stage's title fits the strip over its blocks. */
export const SERVER_TILE_TEXT = { block: 0.6, frame: 0.38 };

const RING_W = 40;
const CACHE_W = 156;
const HOLDERS = ['__west', '__east'];

const ringSide = (id: string): cpufloor.Leaf =>
  cpufloor.leaf(id, 'corering', { label: 'RING', px: RING_W, zone: 'edge' });

/** The part of the die around the tiles, and the two regions the tiles fill. */
export function serverFloor(l2Lines: number): { regions: Rect[]; blocks: Block[] } {
  const cache = cpufloor.leaf('l2s', 'l2', {
    label: 'SHARED CACHE',
    cells: l2Lines,
    sub: `${l2Lines} lines · all cores`,
    px: CACHE_W,
    zone: 'edge',
  });
  const [west, east] = HOLDERS.map((id) => cpufloor.leaf(id, 'stage', { label: '' }));
  const middle = cpufloor.row(
    [west, ringSide('ring0'), cache, ringSide('ring1'), east].filter((n) => n !== undefined),
    { f: 1 },
  );
  const placed: Block[] = [];
  const core = cpufloor.col([middle, planring.fabric()], { f: 1, zone: 'core' });
  cpufloor.placeEdge(planring.serverRingTree(core), planring.R, placed);
  return {
    regions: placed.filter((b) => HOLDERS.includes(b.id)).map((b) => b.rect),
    blocks: placed.filter((b) => !HOLDERS.includes(b.id)),
  };
}

/** The blocks of a core tile that have a wire out of it. */
interface TilePorts {
  /** Where the instructions come in. */
  source: string;
  /** Where the device accesses go out. */
  device: string;
}

/** The wires out of the tiles to the ring, and from the ring to the cache and the system bus. */
export function serverLinks(n: number, { source, device }: TilePorts): L[] {
  const tiles = Array.from({ length: n }, (_, k) => ({ p: `c${k}.`, ring: ringOf(k) }));
  return [
    ...tiles.flatMap(({ p, ring }): L[] => [
      [`${p}dc-ring`, 'mem', `${p}dc`, ring, 3, undefined, true],
      [`${p}src-ring`, 'mem', `${p}${source}`, ring, 3, undefined, true],
      [`${p}dev-ring`, 'mmio', `${p}${device}`, ring, 2],
    ]),
    ...tiles.map(({ p }): L => [`${p}irq`, 'irq', 'intc', `${p}pc`, 1]),
    ...RING_SIDES.flatMap((ring): L[] => [
      [`${ring}-l2`, 'mem', ring, 'l2s', 4, undefined, true],
      [`${ring}-fab`, 'mem', ring, 'fabric', 4, undefined, true],
    ]),
    ['l2-fab', 'mem', 'l2s', 'fabric', 4, undefined, true],
    ['fab-link', 'mem', 'fabric', 'link', 4, undefined, true],
  ];
}
