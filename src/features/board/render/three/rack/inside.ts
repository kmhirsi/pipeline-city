/* oxlint-disable import/max-dependencies -- puts every part under the lid together */
// What a server's lid covers (docs/render/rack.md "Inside a server"): the still parts (the board with its sockets, the wall of the fans, the board before the
// supplies), and all that comes off, each part from its own file.
import { Group } from 'three';
import type * as closeupTypes from '../showcase/closeup';
import { laid } from './boardkit';
import type { ServerCard } from './cardspot';
import { fanModule, fanWall } from './fanwall';
import { guide } from './guide';
import { heatsink } from './heatsink';
import { settled } from './kit';
import type * as kitTypes from './kit';
import { mainboard } from './mainboard';
import { memory } from './memory';
import type * as movingTypes from './moving';
import type * as planTypes from './plan';
import { COUNTS } from './poses';
import { riser } from './riser';
import { loadPlate, processor, socketBody } from './socket';
import type * as tiersTypes from './tiers';

const each = <T>(n: number, make: (k: number) => T): T[] => Array.from({ length: n }, (_, k) => make(k));

/** The parts under the lid. `shell`: what stands still; `roots`: the groups that hold what comes off. */
export interface Inside {
  shell: Group;
  roots: Group[];
  guide: movingTypes.Clear;
  riser: ReturnType<typeof riser>;
  heatsink: movingTypes.Part[];
  plate: movingTypes.Part[];
  cpu: ReturnType<typeof processor>[];
  dimm: movingTypes.Part[];
  fan: ReturnType<typeof fanModule>[];
}

export function serverInside(
  o: {
    chassis: planTypes.Chassis;
    cards: readonly (ServerCard | null)[];
    near?: closeupTypes.NearHost | undefined;
    parts?: tiersTypes.ServerParts | undefined;
  },
  L: kitTypes.Looks,
): Inside {
  const { d } = o.chassis,
    { near, parts = {} } = o,
    shell = new Group(),
    board = laid(),
    onBoard = laid(),
    loose = new Group();
  shell.name = 'server inside';
  fanWall(shell, L);
  mainboard(board, L, { d, visual: parts.board });
  const cpu = each(COUNTS.cpu, (k) => {
      socketBody(board, k, L);
      return processor(k, L);
    }),
    plate = each(COUNTS.plate, (k) => loadPlate(k)),
    sinks = each(COUNTS.heatsink, (k) => heatsink(k, L, parts.heatsink?.[k])),
    dimm = each(COUNTS.dimm, (k) => memory(board, k, { near, visual: parts.dimm?.[k] })),
    fan = each(COUNTS.fan, (k) => fanModule(k, L, parts.fan?.[k])),
    cover = guide(L),
    cards = riser({ d, cards: o.cards, near }, L);
  shell.add(board);
  onBoard.add(...[...cpu, ...plate, ...sinks, ...dimm].map((p) => p.root));
  loose.add(cover.root, cards.root, ...fan.map((p) => p.root));
  return {
    shell: settled(shell),
    roots: [onBoard, loose],
    guide: cover,
    riser: cards,
    heatsink: sinks,
    plate,
    cpu,
    dimm,
    fan,
  };
}
