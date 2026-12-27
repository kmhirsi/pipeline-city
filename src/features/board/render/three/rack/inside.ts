/* oxlint-disable import/max-dependencies -- puts every part under the lid together */
// What a server's lid covers (docs/render/rack.md "Inside a server"): the still parts (the board with its sockets, the wall of the fans, the board before the
// supplies), and all that comes off, each part from its own file. It is built in steps: a server that starts to slide out builds it a little a picture.
import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as closeupTypes from '../showcase/closeup';
import { laid } from './boardkit';
import type { ServerCard } from './cardspot';
import { fanModule, fanWall } from './fanwall';
import { guide } from './guide';
import { heatsink } from './heatsink';
import { settledSteps } from './kit';
import type * as kitTypes from './kit';
import { mainboardSteps } from './mainboard';
import { Memory, memorySockets } from './memory';
import type * as movingTypes from './moving';
import type * as nearTypes from './near';
import type * as planTypes from './plan';
import { COUNTS } from './poses';
import type * as posesTypes from './poses';
import { riserSteps } from './riser';
import type * as riserTypes from './riser';
import { loadPlate, processor, socketBody } from './socket';

/** A model of a stick or of a card that was built since: its number, its root (an overlay lights it), the anchors its stand-ins hang on. */
interface Made {
  kind: 'memory' | 'card';
  k: number;
  root: threeTypes.Object3D;
  anchors: readonly threeTypes.Object3D[];
}

/** What the inside is built with. */
interface Fit {
  chassis: planTypes.Chassis;
  cards: readonly (ServerCard | null)[];
  near?: closeupTypes.NearHost | undefined;
  prepare?: nearTypes.Prepare | undefined;
  made: (it: Made) => void;
}

/** The parts under the lid, by what they are. */
interface Parts {
  shell: Group;
  guide: movingTypes.Clear;
  riser: riserTypes.Riser;
  heatsink: movingTypes.Part[];
  plate: movingTypes.Part[];
  cpu: ReturnType<typeof processor>[];
  memory: Memory;
  fan: ReturnType<typeof fanModule>[];
}

/** The parts under the lid. */
export class Inside {
  /** The groups that hold all of it. */
  readonly roots: readonly Group[];
  /** What each heatsink hides: the processor under it, with its load plate. */
  private readonly under: readonly Group[];

  constructor(readonly parts: Parts) {
    const { plate, cpu, heatsink: sinks, memory, guide: cover, riser, fan } = parts,
      onBoard = laid(),
      loose = new Group();
    this.under = cpu.map((c, k) => {
      const g = new Group(),
        p = plate[k];
      g.add(c.root, ...(p ? [p.root] : []));
      return g;
    });
    onBoard.add(...this.under, ...sinks.map((p) => p.root), memory.root);
    loose.add(cover.root, riser.root, ...fan.map((p) => p.root));
    this.roots = [parts.shell, onBoard, loose];
  }

  /** Is the lid off it? */
  get shown(): boolean {
    return this.roots[0]?.visible === true;
  }

  /** What turns by itself. */
  get rotors(): threeTypes.Object3D[] {
    const { fan, riser } = this.parts;
    return [...fan.map((f) => f.rotor), ...riser.cards.flatMap((c) => c?.spins.map((s) => s.rotor) ?? [])];
  }

  /** What moves by itself, for the stand-ins. */
  get anchors(): threeTypes.Object3D[] {
    const { guide: cover, riser, heatsink: sinks, plate, cpu, memory, fan } = this.parts;
    return [
      ...this.roots,
      ...this.under,
      ...memory.rows.map((r) => r.root),
      ...[cover, riser, ...sinks, ...plate, ...cpu, ...memory.parts, ...fan].flatMap((p) => p.anchors),
    ];
  }

  /** The parts at their poses. Returns the anchors under which something came or went. */
  pose(at: posesTypes.ServerPose): threeTypes.Object3D[] {
    const { parts, under } = this,
      { riser, memory } = parts,
      changed: threeTypes.Object3D[] = [];
    for (const g of this.roots) {
      g.visible = at.lid > 0;
    }
    parts.guide.pose(at.guide);
    riser.pose(at.riser);
    for (const [k, c] of riser.cards.entries()) {
      c?.pose(at.card[k] ?? 0);
    }
    for (const name of ['heatsink', 'plate', 'cpu', 'fan'] as const) {
      for (const [k, p] of parts[name].entries()) {
        p.pose(at[name][k] ?? 0);
      }
    }
    for (const [k, g] of under.entries()) {
      const bare = (at.heatsink[k] ?? 0) > 0;
      if (bare !== g.visible) {
        g.visible = bare;
        changed.push(...[parts.cpu[k], parts.plate[k]].flatMap((p) => p?.anchors ?? []));
      }
    }
    memory.pose(at.dimm);
    return [...changed, ...memory.rows.filter((r) => r.moved()).map((r) => r.root)];
  }

  /** The sticks and the cards near the camera show their dies. */
  see(view: nearTypes.View): void {
    const { memory, riser } = this.parts;
    if (this.shown) {
      memory.see(view);
      for (const c of riser.cards) {
        c?.see(view);
      }
    }
  }
}

/** What stands still under the lid: the board with its sockets, the wall of the fans. */
function* shellSteps(d: number, L: kitTypes.Looks): Generator<void, Group> {
  const shell = new Group(),
    board = laid();
  shell.name = 'server inside';
  shell.add(board);
  fanWall(shell, L);
  yield* mainboardSteps(board, L, d);
  yield;
  for (let k = 0; k < COUNTS.cpu; k++) {
    socketBody(board, k, L);
  }
  board.add(...memorySockets());
  yield;
  return yield* settledSteps(shell);
}

/** Builds the inside of a server, a part a step. */
export function* insideSteps(
  { chassis: { d }, cards, near, prepare, made }: Fit,
  L: kitTypes.Looks,
): Generator<void, Inside> {
  const shell = yield* shellSteps(d, L);
  yield;
  const riser = yield* riserSteps(
    {
      d,
      cards,
      near,
      prepare,
      made: (root, k) => {
        made({ kind: 'card', k, root, anchors: root.parent ? [root.parent] : [] });
      },
    },
    L,
  );
  yield;
  const parts: Parts = {
    shell,
    riser,
    guide: guide(L),
    heatsink: [],
    plate: [],
    cpu: [],
    fan: [],
    memory: new Memory({
      near,
      prepare,
      made: (p, k) => {
        made({ kind: 'memory', k, root: p.root, anchors: p.anchors });
      },
    }),
  };
  for (const [n, make] of [
    [COUNTS.heatsink, (k: number) => parts.heatsink.push(heatsink(k, L))],
    [COUNTS.cpu, (k: number) => parts.cpu.push(processor(k, L))],
    [COUNTS.plate, (k: number) => parts.plate.push(loadPlate(k))],
    [COUNTS.fan, (k: number) => parts.fan.push(fanModule(k, L))],
  ] as const) {
    yield;
    for (let k = 0; k < n; k++) {
      make(k);
    }
  }
  return new Inside(parts);
}
