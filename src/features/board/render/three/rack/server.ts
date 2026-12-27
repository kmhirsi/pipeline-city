// A 2U server on its rails (docs/render/rack.md): its chassis, its front, its rear and its lid. What the lid covers is built when it first comes off, so a
// shut server costs its shell alone.
import { Group } from 'three';
import { decalTop, perforatedFlatRun, screws } from '../casekit3d';
import { debossMat } from '../casekit/maps';
import { serverFront, serverLights } from './front';
import type * as frontTypes from './front';
import { serverInside } from './inside';
import { block, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { SERVER, mm } from './plan';
import type * as planTypes from './plan';
import { serverRear } from './rear';

/** How bright a lit status light is, and how long the drives' lights hold a state (seconds). */
const LIT = 1.4,
  BEAT = 0.13;
/** The fans' speed (radians a second). */
const SPIN = 34;

/** The floor, the two sides and the inner rail on each. */
function chassis(g: Group, L: kitTypes.Looks, d: number): void {
  const { w, h, sheet } = SERVER,
    half = w / 2;
  g.add(block({ x: [-half, half], y: [0, sheet], z: [-d, 0] }, L.steel));
  const wall = { x: [half - sheet, half] as const, y: [0, h - sheet] as const, z: [-d, 0] as const },
    rail = { x: [half, half + 2.6] as const, y: [h / 2 - 15, h / 2 + 15] as const, z: [-d + 4, -8] as const };
  g.add(block(wall, L.steel), block(mirrored(wall), L.steel), block(rail, L.bright), block(mirrored(rail), L.bright));
}

/** The lid: its sheet, two vented fields, the latch it lifts by, the maker's mark pressed in it, its screws. */
function lidOf(L: kitTypes.Looks, d: number): Group {
  const g = new Group(),
    { w, h, sheet } = SERVER,
    half = w / 2,
    top = mm(h);
  g.name = 'server lid';
  g.add(block({ x: [-half, half], y: [h - sheet, h], z: [-d, -1] }, L.steel, 0.4));
  const vents = perforatedFlatRun(
    top,
    [[mm(-half + 14), mm(half - 14), mm(-104), mm(-86)]],
    'slot',
    mm(7),
    0x95_9a_a3,
    {
      metal: 0.6,
    },
  );
  g.add(...vents.children);
  g.add(block({ x: [-24, 24], y: [h, h + 0.6], z: [-222, -194] }, L.plastic, 0.3));
  g.add(block({ x: [-19, 19], y: [h + 0.6, h + 1.2], z: [-218, -208] }, L.touch, 0.3));
  g.add(
    decalTop(
      -top - 1,
      mm(-46),
      mm(46),
      mm(-300),
      mm(-277),
      debossMat('server-lid', 'hako', 512, 128, '#2a2d32', '#b9bac0'),
    ),
  );
  const spots = [-1, 1].flatMap((s) => [-30, 30 - d].map((z) => ({ x: mm(s * (half - 8)), y: top, z: mm(z) })));
  g.add(screws(spots, 'y+', mm(3), L.satin));
  return g;
}

/** A drive light's state in a beat: on two times in three, in no order the eye finds. */
const works = (beat: number, group: number): boolean => (beat * 31 + group * 17 + ((beat * beat) % 11)) % 6 < 4;

export class Server {
  /** In the rack's frame: it slides along z. */
  readonly root = new Group();
  readonly lid: Group;
  /** What the lid covers; null until it first comes off. */
  inside: Group | null = null;
  rotors: Group[] = [];
  private readonly lights: frontTypes.ServerLights = serverLights();

  constructor(
    private readonly L: kitTypes.Looks,
    private readonly plan: planTypes.Chassis,
  ) {
    const { d } = plan;
    this.root.name = 'server';
    const shell = new Group();
    chassis(shell, L, d);
    shell.add(serverFront(L, this.lights), serverRear(L, d, this.lights.power));
    this.lid = settled(lidOf(L, d));
    this.root.add(settled(shell), this.lid);
    this.run(0, false);
  }

  /** Takes the lid off (true) or puts it back. Returns whether the inside was built for it. */
  open(off: boolean): boolean {
    this.lid.visible = !off;
    const first = off && !this.inside;
    if (first) {
      const { root, rotors } = serverInside(this.L, this.plan.d);
      this.inside = settled(root);
      this.rotors = rotors.map((r) => settled(r));
      this.root.add(this.inside);
    }
    if (this.inside) {
      this.inside.visible = off;
    }
    return first;
  }

  /** On its rails, `out` from 0 (in the rack) to 1 (all the way out). `at`: its ears' place in the rack (mm). */
  slide(at: number, out: number): void {
    this.root.position.z = mm(at + this.plan.pull * out);
  }

  /** The server at the time `t` (seconds): its lights, and its fans. */
  run(t: number, on: boolean): void {
    const { power, work } = this.lights,
      beat = Math.floor(t / BEAT);
    power.emissiveIntensity = on ? LIT : 0;
    for (const [k, m] of work.entries()) {
      m.emissiveIntensity = on && works(beat, k) ? LIT : 0;
    }
    for (const r of this.rotors) {
      r.rotation.z = on ? -t * SPIN : r.rotation.z;
    }
  }
}
