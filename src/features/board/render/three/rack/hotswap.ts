/* oxlint-disable import/max-dependencies -- the drives, the supplies and their lights, in one place */
// What comes out of a server that runs, without its lid (docs/render/rack.md "Inside a server"): the sixteen drives in front and the two supplies at the rear, with
// their lights. Until one moves, only its face is built: the sixteen faces are one set of copies, a supply is its rear end.
import { Box3, Group, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { smooth } from '@/core/render/lod/lod';
import { screenPx } from '@/core/render/three/artlod';
import type * as closeupTypes from '../showcase/closeup';
import { alike } from './alike';
import { Faces, caddy } from './caddy';
import type * as caddyTypes from './caddy';
import { cage } from './cage';
import { bankBack } from './front';
import { settled } from './kit';
import type * as kitTypes from './kit';
import type * as movingTypes from './moving';
import { SUPPLY, mm } from './plan';
import type * as posesTypes from './poses';
import { powerBoard } from './powerboard';
import { BAY_X } from './serverplan';
import { ServerLights } from './serverlights';
import { supply } from './supply';
import { supplySpot, supplyTail } from './supplytail';
import { caddyTone } from './tiers';
import type * as tiersTypes from './tiers';

const PAIR = [0, 1] as const;
const AT = new Vector3();
/** A supply in its own frame, and the zoom its cover goes over: sooner than a drive's, as the whole width of it fits in the view then. */
const BODY = new Box3(new Vector3(0, 0, -mm(SUPPLY.d)), new Vector3(mm(SUPPLY.w), mm(SUPPLY.h), 0)),
  SUPPLY_BAND = [0.32, 0.46] as const;

export class HotSwap {
  /** What turns by itself. */
  readonly rotors: threeTypes.Object3D[] = [];
  readonly lights: ServerLights;
  readonly supplies: (ReturnType<typeof supply> | null)[] = [null, null];
  private readonly caddies: (caddyTypes.Caddy | null)[] = BAY_X.map(() => null);
  /** The bays with no drive: their caddies are empty, their lights out. */
  private readonly bare = new Set<number>();
  readonly faces: Faces;
  /** What closes the banks from inside, while nothing lets the eye in behind them. */
  private readonly back: Group;
  /** What stands behind the drives and before the supplies: it shows with the lid off, or through an empty bay. */
  private readonly within = new Group();
  private readonly tails: Group[];
  private readonly bays: readonly Group[];
  private hasCage = false;
  private hasPower = false;

  /** `root`: the server's frame; `d`: how deep it is; `near`: the drives show their insides from near; `parts`: which tiers it has. */
  constructor(
    private readonly root: Group,
    private readonly L: kitTypes.Looks,
    private readonly o: {
      d: number;
      near?: closeupTypes.NearHost | undefined;
      parts: tiersTypes.OwnParts;
    },
  ) {
    this.faces = new Faces(L);
    this.back = bankBack(L);
    this.tails = PAIR.map((k) => this.tail(k));
    const front = new Group(),
      bays = BAY_X.map((x) => {
        const g = new Group();
        g.position.x = mm(x);
        return g;
      });
    front.add(...bays);
    this.within.visible = false;
    root.add(this.faces.root, this.back, this.within, ...this.tails, front);
    this.bays = bays;
    this.lights = new ServerLights({ root, front, bays, tails: this.tails });
    this.rotors.push(this.lights.mesh);
    for (const k of BAY_X.keys()) {
      this.faces.kind(k, caddyTone(o.parts.drive[k] ?? undefined));
    }
  }

  /** The rear end of the supply `k`. */
  private tail(k: 0 | 1): Group {
    const tail = alike(settled(supplyTail(this.L, this.o.parts.psu[k] ?? undefined)));
    supplySpot(tail, k, this.o.d);
    return tail;
  }

  /** Another kind of drive or supply is in the place `k` (`parts`), while none is seen there. */
  refit(row: 'drive' | 'psu', k: number): void {
    const { caddies, lights, root, rotors, supplies, tails } = this;
    if (row === 'drive') {
      caddies[k]?.root.removeFromParent();
      caddies[k] = null;
      lights.host('drive', k, this.bays[k] ?? root);
      this.faces.kind(k, caddyTone(this.o.parts.drive[k] ?? undefined));
      return;
    }
    const i = k === 0 ? 0 : 1,
      old = tails[i],
      was = supplies[i],
      tail = this.tail(i);
    tail.visible = old?.visible !== false;
    old?.removeFromParent();
    root.add(tail);
    tails[i] = tail;
    if (was) {
      was.root.removeFromParent();
      rotors.splice(rotors.indexOf(was.rotor), 1);
      supplies[i] = null;
      this.supply(i).pose(1);
    }
    lights.host('supply', i, tail.visible ? tail : (supplies[i]?.body ?? tail));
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
      this.within.add(settled(g));
    }
  }

  /** A drive is in the caddy of the bay `k`, or none. */
  fill(k: number, drive: boolean): void {
    const part = this.caddies[k];
    if (drive) {
      this.bare.delete(k);
    } else {
      this.bare.add(k);
    }
    this.lights.bare = this.bare;
    if (part) {
      part.drive.visible = drive;
    }
  }

  /** The drives at their poses; whether a model was built for it. */
  drives(at: readonly number[]): boolean {
    let built = false;
    for (const [k, u] of at.entries()) {
      let part = this.caddies[k];
      if (!part && u > 0) {
        this.cage();
        part = caddy(k, this.L, { near: this.o.near, visual: this.o.parts.drive[k] ?? undefined });
        part.root.visible = false;
        part.drive.visible = !this.bare.has(k);
        this.caddies[k] = part;
        this.root.add(part.root);
        built = true;
      }
      if (part && part.root.visible !== u > 0) {
        // (back in its bay it is one of the sixteen copies again)
        part.root.visible = u > 0;
        this.lights.host('drive', k, u > 0 ? part.root : (this.bays[k] ?? part.root));
        this.faces.show(k, u === 0);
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
      this.within.add(powerBoard(this.L, this.o.d));
    }
    const s = supply(k, this.L, { d: this.o.d, visual: this.o.parts.psu[k] ?? undefined }),
      tail = this.tails[k];
    this.supplies[k] = s;
    this.root.add(s.root);
    this.rotors.push(s.rotor);
    s.root.visible = tail?.visible === false;
    return s;
  }

  /** With the lid off, or a drive or a supply out, what is behind them shows; else a supply is its rear end. Whether that changed. */
  open({ lid, caddy: out, psu }: Pick<posesTypes.ServerPose, 'lid' | 'caddy' | 'psu'>): boolean {
    const open = lid > 0 || [...out, ...psu].some((u) => u > 0),
      changed = open !== this.within.visible;
    this.within.visible = open;
    this.back.visible = !open;
    for (const k of PAIR) {
      const s = this.supplies[k],
        tail = this.tails[k];
      if (s && tail && s.root.visible !== open) {
        s.root.visible = open;
        tail.visible = !open;
        this.lights.host('supply', k, open ? s.body : tail);
      }
    }
    return changed;
  }

  /** From near a supply's cover goes and its inside shows: the camera's zoom at the nearest point of it. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    for (const s of this.supplies) {
      if (s) {
        s.body.worldToLocal(AT.copy(cam.position));
        const zoom = screenPx(BODY.distanceToPoint(AT), cam.fov, H);
        s.cover(1 - smooth(SUPPLY_BAND[0], SUPPLY_BAND[1], zoom));
      }
    }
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
