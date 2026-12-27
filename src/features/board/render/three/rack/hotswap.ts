/* oxlint-disable import/max-dependencies -- the drives, the supplies and their lights, in one place */
// What comes out of a server that runs, without its lid (docs/render/rack.md "The parts"): the sixteen drives in front and the two supplies at the rear, with
// their lights. Until one moves, only its face is built: the sixteen faces are one set of copies, a supply is its rear end.
import { Group } from 'three';
import type * as threeTypes from 'three';
import type * as driveinnerTypes from '../driveinner3d';
import { Faces, caddy } from './caddy';
import { cage } from './cage';
import { bankBack } from './front';
import { settled } from './kit';
import type * as kitTypes from './kit';
import type * as movingTypes from './moving';
import { mm } from './plan';
import { powerBoard } from './powerboard';
import { BAY_X } from './serverplan';
import { ServerLights } from './serverlights';
import { supply } from './supply';
import { supplySpot, supplyTail } from './supplytail';

const PAIR = [0, 1] as const;

export class HotSwap {
  /** What turns by itself. */
  readonly rotors: threeTypes.Object3D[] = [];
  readonly lights: ServerLights;
  readonly supplies: (ReturnType<typeof supply> | null)[] = [null, null];
  private readonly caddies: (movingTypes.Part | null)[] = BAY_X.map(() => null);
  private readonly faces: Faces;
  /** What closes the banks and the supplies' bays from inside, until something of theirs is out. */
  private readonly back: Group;
  private readonly tails: readonly Group[];
  private hasCage = false;
  private hasPower = false;

  /** `root`: the server's frame; `d`: how deep it is; `host`: the drives show their dies from near. */
  constructor(
    private readonly root: Group,
    private readonly L: kitTypes.Looks,
    private readonly o: { d: number; host?: driveinnerTypes.DriveHost | undefined },
  ) {
    this.faces = new Faces(L);
    this.back = bankBack(L);
    this.tails = PAIR.map((k) => {
      const tail = settled(supplyTail(L));
      supplySpot(tail, k, o.d);
      return tail;
    });
    const front = new Group(),
      bays = BAY_X.map((x) => {
        const g = new Group();
        g.position.x = mm(x);
        return g;
      });
    front.add(...bays);
    root.add(this.faces.root, this.back, ...this.tails, front);
    this.lights = new ServerLights({ root, front, bays, tails: this.tails });
    this.rotors.push(this.lights.mesh);
  }

  get parts(): readonly (movingTypes.Part | null)[] {
    return [...this.caddies, ...this.supplies];
  }

  /** The cage behind the drives, with its backplane. */
  cage(): void {
    if (!this.hasCage) {
      const g = new Group();
      this.hasCage = true;
      cage(g, this.L);
      this.back.visible = false;
      this.root.add(settled(g));
    }
  }

  /** The drives at their poses; whether a model was built for it. */
  drives(at: readonly number[]): boolean {
    let built = false;
    for (const [k, u] of at.entries()) {
      let part = this.caddies[k];
      if (!part && u > 0) {
        this.cage();
        part = caddy(k, this.L, this.o.host);
        this.caddies[k] = part;
        this.root.add(part.root);
        this.faces.show(k, false);
        this.lights.host('drive', k, part.root);
        built = true;
      }
      part?.pose(u);
    }
    return built;
  }

  /** The supply `k`, built if it is not. */
  supply(k: 0 | 1): ReturnType<typeof supply> {
    const was = this.supplies[k];
    if (was) {
      return was;
    }
    if (!this.hasPower) {
      this.hasPower = true;
      this.root.add(powerBoard(this.L, this.o.d));
    }
    const s = supply(k, this.L, this.o.d),
      tail = this.tails[k];
    this.supplies[k] = s;
    this.root.add(s.root);
    this.rotors.push(s.rotor);
    if (tail) {
      tail.visible = false;
    }
    this.lights.host('supply', k, s.body);
    return s;
  }

  power(at: readonly number[]): boolean {
    let built = false;
    for (const k of PAIR) {
      const u = at[k] ?? 0;
      built ||= u > 0 && !this.supplies[k];
      if (u > 0 || this.supplies[k]) {
        this.supply(k).pose(u);
      }
    }
    return built;
  }
}
