// The server's board (docs/render/rack.md "The board"): all that stands on it stands on the board, clear of the processors, of the memory and of each other.
import { describe, expect, it } from 'vitest';
import { LANES } from './board2';
import { CHIPSET, SWITCH, boardPlan } from './boardplan';
import type * as boardplanTypes from './boardplan';
import { BOARD, CHASSIS } from './plan';
import { CPUS, DIMMS, SINK, SOCKET, behind } from './serverplan';

interface Named extends boardplanTypes.Place {
  name: string;
}
const as = (name: string, list: readonly boardplanTypes.Place[]): Named[] =>
  list.map(({ x, y, w, d }, k) => ({ name: `${name} ${k}`, x, y, w, d }));
const round = (name: string, list: readonly boardplanTypes.Spot[], size: number): Named[] =>
  as(
    name,
    list.map(([x, y]) => ({ x, y, w: size, d: size })),
  );

/** All that has a body on the board of a chassis. */
const bodies = (chassis: (typeof CHASSIS)['short' | 'deep'], second: boolean): Named[] => {
  const p = boardPlan(chassis, second);
  return [
    ...round('coil', p.coils, second ? 6.4 : 7),
    ...round('can', p.cans, 5),
    ...as(
      'stage',
      p.stages.map(([x, y]) => ({ x, y, w: 5, d: 6 })),
    ),
    ...as('chip', p.chips),
    ...as('pins', p.pins),
    ...as('drive socket', p.drives),
    ...as('power socket', p.power),
    ...as('port', p.ports),
    ...as('start drive', p.sticks),
    ...as(
      'processor',
      CPUS.map((x) => ({ x, y: SINK.y, w: SOCKET.w, d: SOCKET.d })),
    ),
    ...as(
      'stick',
      DIMMS.map((x) => ({ x, y: SINK.y, w: 7, d: 133 })),
    ),
    ...as('chipset', [second ? LANES : CHIPSET, ...(behind(chassis) > 0 ? [SWITCH] : [])]),
  ];
};
/** Is it off the board of a chassis? */
const isOff = ({ x, y, w, d }: Named, y0: number): boolean =>
  x - w / 2 < 0 || x + w / 2 > BOARD.w || y - d / 2 < y0 || y + d / 2 > BOARD.d;
const meet = (a: Named, b: Named): boolean =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.d + b.d) / 2;

describe.each([
  ['short', 'first', false],
  ['deep', 'first', false],
  ['short', 'second', true],
  ['deep', 'second', true],
] as const)('the board of the %s server, the %s one', (kind, _, second) => {
  const all = bodies(CHASSIS[kind], second);

  it('holds all that stands on it', () => {
    const y0 = -behind(CHASSIS[kind]);
    expect(all.filter((o) => isOff(o, y0)).map((o) => o.name)).toStrictEqual([]);
  });

  it('puts no two parts in one place', () => {
    const pairs = all.flatMap((a, i) =>
      all
        .slice(i + 1)
        .filter((b) => meet(a, b))
        .map((b) => `${a.name}, ${b.name}`),
    );
    expect(pairs).toStrictEqual([]);
  });
});
