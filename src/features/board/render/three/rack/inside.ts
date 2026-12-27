/* oxlint-disable import/max-dependencies -- puts every part under the lid together */
// What a server's lid covers (docs/render/rack.md "Inside a server"): the still parts (the board with its sockets, the wall of the fans, the board before the
// supplies), and all that comes off, each part from its own file. It is built in steps: a server that starts to slide out builds it a little a picture.
import { Group } from 'three';
import type * as threeTypes from 'three';
import { whole } from '@/core/render/three/steps';
import type { CpuSpec } from '@/features/board/sim/specs';
import type * as closeupTypes from '../showcase/closeup';
import { laid } from './boardkit';
import type { ServerCard } from './cardspot';
import { CpuDie } from './cpudie';
import { fanModule, fanWall } from './fanwall';
import { guide } from './guide';
import { heatsink } from './heatsink';
import { settledSteps } from './kit';
import type * as kitTypes from './kit';
import { mainboardSteps } from './mainboard';
import type * as mainboardTypes from './mainboard';
import { Memory, memorySockets } from './memory';
import type * as movingTypes from './moving';
import type * as nearTypes from './near';
import type * as planTypes from './plan';
import { COUNTS } from './poses';
import type * as posesTypes from './poses';
import { riserSteps } from './riser';
import type * as riserTypes from './riser';
import { loadPlate, processor, socketBody } from './socket';
import type * as tiersTypes from './tiers';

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
  /** Which tier of each part (`tiers.ts`). */
  parts: tiersTypes.ServerParts;
  near?: closeupTypes.NearHost | undefined;
  prepare?: nearTypes.Prepare | undefined;
  made: (it: Made) => void;
}

/** The parts under the lid, by what they are. */
interface Parts {
  shell: Group;
  guide: movingTypes.Clear;
  riser: riserTypes.Riser;
  heatsink: movingTypes.Clear[];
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
  /** The two processors' dies. */
  readonly dies: readonly CpuDie[];
  /** How far each heatsink has made way for the die under it, and the guide for both (0 to 1); how much of the guide an overlay leaves. */
  private readonly clear = [0, 0];
  private guided = 1;
  private at: posesTypes.ServerPose | null = null;

  constructor(
    readonly parts: Parts,
    near?: closeupTypes.NearHost,
  ) {
    const { plate, cpu, heatsink: sinks, memory, guide: cover, riser, fan } = parts,
      onBoard = laid(),
      loose = new Group();
    this.dies = cpu.map((c) => new CpuDie(c, near));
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

  /** The processors by socket: null for an empty one, none given for one that no game knows of. */
  wear(cpus: readonly (CpuSpec | null)[]): void {
    for (const [k, d] of this.dies.entries()) {
      const cpu = cpus[k];
      if (cpu !== undefined) {
        d.wear(cpu);
      }
    }
  }

  /** Another heatsink, fan or stick is in the place `k`, at the pose of its place. */
  refit(
    row: 'heatsink' | 'fan' | 'dimm',
    k: number,
    { L, visual }: { L: kitTypes.Looks; visual: string | undefined },
  ): void {
    const { parts, at } = this,
      stand = <T extends movingTypes.Part>(list: T[], p: T): void => {
        const was = list[k];
        was?.root.parent?.add(p.root);
        was?.root.removeFromParent();
        list[k] = p;
        p.pose(at?.[row][k] ?? 0);
      };
    if (row === 'dimm') {
      parts.memory.wear(k);
    } else if (row === 'fan') {
      stand(parts.fan, fanModule(k, L, visual));
    } else {
      stand(parts.heatsink, heatsink(k, L, visual));
      this.uncover();
    }
  }

  /** Another board stands in it, with its sockets. */
  reboard(o: mainboardTypes.WhichBoard, L: kitTypes.Looks): void {
    const { shell } = this.parts;
    shell.clear();
    shell.add(whole(shellSteps(o, L)));
  }

  /** What turns by itself. */
  get rotors(): threeTypes.Object3D[] {
    const { fan, riser } = this.parts;
    return [...fan.flatMap((f) => f.rotors), ...riser.cards.flatMap((c) => c?.spins.map((s) => s.rotor) ?? [])];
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
    const { parts } = this,
      { riser, memory } = parts;
    this.at = at;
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
    memory.pose(at.dimm);
    return [...this.uncover(), ...memory.rows.filter((r) => r.moved()).map((r) => r.root)];
  }

  /** An overlay leaves `a` of the guide (0 to 1). */
  veil(a: number): void {
    this.guided = a;
    this.uncover();
  }

  /** What stands over each processor, as solid as the camera leaves it; one that a hand moves stays whole. Returns the anchors under which something came or went. */
  private uncover(): threeTypes.Object3D[] {
    const { parts, under, clear, at } = this,
      changed: threeTypes.Object3D[] = [];
    parts.guide.dim(this.guided * (at?.guide === 0 ? 1 - Math.max(...clear) : 1));
    for (const [k, g] of under.entries()) {
      const off = at?.heatsink[k] ?? 0,
        gone = off === 0 ? (clear[k] ?? 0) : 0,
        bare = off > 0 || gone > 0;
      parts.heatsink[k]?.dim(1 - gone);
      if (bare !== g.visible) {
        g.visible = bare;
        changed.push(...[parts.cpu[k], parts.plate[k]].flatMap((p) => p?.anchors ?? []));
      }
    }
    return changed;
  }

  /** The processors, the sticks and the cards near the camera show their dies. Returns the anchors under which something came or went. */
  see(view: nearTypes.View): threeTypes.Object3D[] {
    const { memory, riser } = this.parts;
    if (!this.shown) {
      return [];
    }
    memory.see(view);
    for (const c of riser.cards) {
      c?.see(view);
    }
    for (const [k, d] of this.dies.entries()) {
      this.clear[k] = d.see(view);
    }
    return this.uncover();
  }
}

/** What stands still under the lid: the board with its sockets, the wall of the fans. */
function* shellSteps(o: mainboardTypes.WhichBoard, L: kitTypes.Looks): Generator<void, Group> {
  const shell = new Group(),
    board = laid();
  shell.name = 'server inside';
  shell.add(board);
  fanWall(shell, L);
  yield* mainboardSteps(board, L, o);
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
  { chassis: { d }, cards, parts: tiers, near, prepare, made }: Fit,
  L: kitTypes.Looks,
): Generator<void, Inside> {
  const shell = yield* shellSteps({ d, visual: tiers.board }, L);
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
      visuals: tiers.dimm,
      near,
      prepare,
      made: (p, k) => {
        made({ kind: 'memory', k, root: p.root, anchors: p.anchors });
      },
    }),
  };
  for (const [n, make] of [
    [COUNTS.heatsink, (k: number) => parts.heatsink.push(heatsink(k, L, tiers.heatsink?.[k]))],
    [COUNTS.cpu, (k: number) => parts.cpu.push(processor(k, L))],
    [COUNTS.plate, (k: number) => parts.plate.push(loadPlate(k))],
    [COUNTS.fan, (k: number) => parts.fan.push(fanModule(k, L, tiers.fan?.[k]))],
  ] as const) {
    yield;
    for (let k = 0; k < n; k++) {
      make(k);
    }
  }
  return new Inside(parts, near);
}
