// The rack's network switch, 1 unit (docs/render/rack.md "The gear"): its shell, its rear, its lid, its lights. Its inside is built when the lid first comes off.
import { Group } from 'three';
import { RACK_SWITCH } from '@/features/network/sim/rackswitch';
import { LAMP, Lamps } from './lamps';
import { inlet } from './mains';
import { EarMount, LoosePart } from './hands';
import type { SwitchState } from './state';
import { STATUS_AT, switchFront, switchLamps } from './switchface';
import type * as faceTypes from './switchface';
import { switchInside } from './switchinside';
import {
  UNIT,
  block,
  debossMat,
  decalTop,
  face,
  mirrored,
  mm,
  perforated,
  perforatedFlatRun,
  screws,
  settled,
} from './parts';
import type * as partsTypes from './parts';

/** The switch: its chassis, its depth (mm). */
export const SWITCH = { w: 438, h: UNIT - 0.8, d: 240, sheet: 1 } as const;
/** Its inlet in its own frame, the mouth looking to the rear (mm). */
export const SWITCH_INLET = { x: 176, y: 22, z: -SWITCH.d - 1.6 } as const;
/** The fans' speed (radians a second), and how long a traffic light holds a state (seconds). */
const SPIN = 60,
  BEAT = 0.06,
  /** How bright a light is. */
  LIT = 1.4;

/** Does the traffic light of port `p` shine in this beat, for a port that is `busy` (0 to 1)? */
const blinks = (beat: number, p: number, busy: number): boolean =>
  ((beat * 37 + p * 53 + ((beat * beat) % 13)) % 16) / 16 < 0.15 + busy * 0.75;

/** The rear, built as seen from behind and turned: the fans' grilles, the inlet, the ground screw. */
function rear(L: partsTypes.Looks): Group {
  const g = new Group(),
    { w, h, d, sheet } = SWITCH;
  g.rotation.y = Math.PI;
  g.position.z = -mm(d);
  g.add(block({ x: [-w / 2, w / 2], y: [0, h], z: [-sheet, 0] }, L.steel));
  for (const x of [150, 106]) {
    perforated(g, face([x - 18, x + 18], [3.6, 39.6]), {
      z: 1,
      kind: 'hex',
      pitch: mm(4),
      tone: 0x95_9a_a3,
      metal: 0.6,
    });
    const spots = [-1, 1].flatMap((a) => [-1, 1].map((b) => ({ x: mm(x + a * 16), y: mm(21.6 + b * 16), z: 6 })));
    g.add(screws(spots, 'z+', mm(2.2), L.satin));
  }
  inlet(g, { x: -SWITCH_INLET.x, y: SWITCH_INLET.y }, L);
  g.add(screws([{ x: mm(-140), y: mm(12), z: 0 }], 'z+', mm(3), L.bright));
  return g;
}

/** The lid: its sheet, a vented field over the chip, the maker's mark pressed in it, its screws. */
function lidOf(L: partsTypes.Looks): Group {
  const g = new Group(),
    { w, h, d, sheet } = SWITCH,
    top = mm(h);
  g.name = 'switch lid';
  g.add(block({ x: [-w / 2, w / 2], y: [h - sheet, h], z: [-d, -1] }, L.steel, 0.4));
  const vents = perforatedFlatRun(top, [[mm(-90), mm(40), mm(-160), mm(-86)]], 'slot', mm(6), 0x95_9a_a3, {
    metal: 0.6,
  });
  const mark = decalTop(-top - 2, mm(96), mm(176), -mm(70), -mm(50), debossMat('switch-lid', 'relay', 512, 128));
  g.add(...vents.children, mark);
  return g;
}

export class RackSwitch {
  /** In the rack's frame at the ears' place. */
  readonly root = new Group();
  readonly lid: LoosePart;
  readonly lamps = new Lamps(switchLamps());
  inside: Group | null = null;
  /** The finned block over the chip. */
  private sink: Group | null = null;
  private isBare = false;
  rotors: Group[] = [];
  private readonly mount: EarMount;

  constructor(
    private readonly L: partsTypes.Looks,
    modules: faceTypes.Cages = {},
  ) {
    const shell = new Group(),
      { w, h, d, sheet } = SWITCH,
      wall = { x: [w / 2 - sheet, w / 2] as const, y: [0, h - sheet] as const, z: [-d, 0] as const };
    this.root.name = 'rack switch';
    this.mount = new EarMount(shell, { h }, L);
    shell.add(
      block({ x: [-w / 2, w / 2], y: [0, sheet], z: [-d, 0] }, L.steel),
      block(wall, L.steel),
      block(mirrored(wall), L.steel),
      switchFront(L, modules),
      rear(L),
    );
    const lid = settled(lidOf(L)),
      spots = [-1, 1].flatMap((s) => [-24, -d + 14].map((z) => ({ x: mm(s * (w / 2 - 7)), y: mm(h), z: mm(z) }))),
      lidScrews = screws(spots, 'y+', mm(2.6), L.satin);
    lid.add(lidScrews);
    this.lid = new LoosePart(lid, { move: 'lid', screws: lidScrews, away: true });
    this.root.add(settled(shell), lid, this.mount.screws, this.lamps.mesh);
  }

  /** `out`: its way out of the rack; `open`: its lid's way off (0 to 1 each). */
  pose(out: number, open: number): void {
    this.mount.draw(this.root, out);
    this.lid.to(open);
    if (open > 0 && !this.inside) {
      this.build();
    }
    if (this.inside) {
      this.inside.visible = open > 0;
    }
  }

  /** Without the finned block over the chip, for the overlay. */
  bare(on: boolean): void {
    this.isBare = on;
    if (this.sink) {
      this.sink.visible = !on;
    }
  }

  private build(): void {
    const { root, rotors, sink } = switchInside(this.L, -SWITCH.d);
    sink.removeFromParent();
    this.inside = settled(root);
    this.sink = settled(sink);
    this.sink.visible = !this.isBare;
    this.inside.add(this.sink);
    this.rotors = rotors.map((r) => settled(r));
    this.root.add(this.inside);
  }

  /** Its lights and its fans at the time `t` (seconds). A port's left light is its link, amber on a slow one; the right one is its traffic. */
  run(t: number, { on, ports, fault }: SwitchState): void {
    const beat = Math.floor(t / BEAT),
      n = RACK_SWITCH.copper.ports;
    for (const [p, { up, busy }] of ports.entries()) {
      const lit = on && up,
        works = busy > 0 && blinks(beat, p, busy);
      if (p < n) {
        this.lamps.set(p * 2, LAMP.green, lit ? LIT : 0);
        this.lamps.set(p * 2 + 1, LAMP.amber, lit && works ? LIT : 0);
      } else {
        this.lamps.set(n + p, LAMP.cyan, lit ? LIT * (works || busy === 0 ? 1 : 0.25) : 0);
      }
    }
    // (a light that warns goes on and off twice a second)
    const warns = Math.floor(t / 0.25) % 2 === 0 ? LIT : 0,
      bad = [false, false, fault === 'fan', fault === 'hot'];
    for (const [k, b] of bad.entries()) {
      const level = b ? warns : LIT;
      this.lamps.set(STATUS_AT + k, b ? LAMP.red : LAMP.green, on ? level : 0);
    }
    for (const [k, r] of this.rotors.entries()) {
      r.rotation.z = on && !(fault === 'fan' && k === 0) ? -t * SPIN : r.rotation.z;
    }
  }
}
