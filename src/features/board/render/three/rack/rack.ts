// The first server rack (docs/render/rack.md): an open frame and two 2U servers on rails; all else in it is the gear's (`gear/gear.ts`). A model only: nothing of
// the game builds it yet (`world/devrack.ts` stands it in the room, `showcase/rack.ts` in the preview). From afar its parts draw as merged stand-ins, as the PC's (`partlod.ts`).
import { Box3, Group } from 'three';
import type * as threeTypes from 'three';
import { screenPx } from '@/core/render/three/artlod';
import { PartLod } from '@/core/render/three/partlod';
import { rackFrame } from './frame';
import { block, looks, mirrored, settled } from './kit';
import type * as kitTypes from './kit';
import { RACK, RACKS, SERVER, SERVERS_AT, mm, unitY } from './plan';
import type * as planTypes from './plan';
import { isShut } from './poses';
import type * as posesTypes from './poses';
import { Server } from './server';
import type * as serverTypes from './server';
import type * as stateTypes from './state';

const SEEN = new Box3();

/** A server's place in the rack: its floor over its lowest unit's foot. */
const seat = (unit: number): number => unitY(unit) + 0.8;

/** A slide between the rack and a server on each side: the rack's half, in `frame`, and the middle half, given back: it comes out half the server's way. */
function slides(frame: Group, { unit, rail }: { unit: number; rail: number }, L: kitTypes.Looks): Group {
  const y = seat(unit) + SERVER.h / 2,
    half = SERVER.w / 2,
    outer = {
      x: [half + 5.4, RACK.w / 2 - RACK.sheet] as const,
      y: [y - 21, y + 21] as const,
      z: [RACK.sheet, rail - 3] as const,
    },
    middle = { x: [half + 2.6, half + 5.4] as const, y: [y - 18, y + 18] as const, z: [6, rail - 10] as const },
    mid = new Group();
  frame.add(block(outer, L.satin), block(mirrored(outer), L.satin));
  mid.add(block(middle, L.bright), block(mirrored(middle), L.bright));
  mid.name = 'server slide';
  return settled(mid);
}

export class Rack {
  readonly root = new Group();
  readonly servers: Server[] = [];
  /** The slides' middle halves. */
  private readonly mids: Group[] = [];
  /** The servers off their place, or open: each has its own stand-ins. The others share the rack's, so a shut rack is a few draws from afar. */
  private readonly apart = new Set<number>();
  private readonly lod: PartLod;
  /** The rack's room, its servers in, in its own frame. */
  private readonly box: Box3;

  /** `fits`: what each server is built with, the lowest first (`server.ts`). */
  constructor(plan: planTypes.RackPlan = RACKS.half, fits: readonly serverTypes.ServerFit[] = []) {
    const L = looks(),
      { rail } = plan,
      frame = rackFrame(plan, L);
    this.root.name = 'rack';
    for (const [k, unit] of SERVERS_AT.entries()) {
      const s = new Server(L, plan.chassis, { ...fits[k], rail });
      s.root.position.y = mm(seat(unit));
      const mid = slides(frame, { unit, rail }, L);
      this.mids.push(mid);
      this.servers.push(s);
      this.root.add(s.root, mid);
    }
    this.root.add(settled(frame));
    this.box = new Box3().setFromObject(this.root);
    this.lod = new PartLod(this.root, () => ({
      anchors: [...this.apart].flatMap((k) => this.anchorsOf(k)),
      skip: this.servers.flatMap((s) => s.rotors),
    }));
  }

  /** What moves or shows by itself of the server `k`. */
  private anchorsOf(k: number): threeTypes.Object3D[] {
    const mid = this.mids[k];
    return [...(this.servers[k]?.anchors ?? []), ...(mid ? [mid] : [])];
  }

  /** The server `k` comes out on its rails (0 to 1), its lid on or off. */
  pull(k: number, out: number, lidOff = false): void {
    this.pose(k, { slide: out, lid: lidOff ? 1 : 0 });
  }

  /** The parts of the server `k` named in `to` move (`poses.ts`). */
  pose(k: number, to: Partial<posesTypes.ServerPose>): void {
    const s = this.servers[k],
      mid = this.mids[k];
    if (!s || !mid) {
      return;
    }
    const built = s.pose(to),
      apart = !isShut(s.at),
      moved = apart !== this.apart.has(k);
    if (apart) {
      this.apart.add(k);
    } else {
      this.apart.delete(k);
    }
    mid.position.z = mm(s.way / 2);
    if (built || moved) {
      this.standIns();
    }
  }

  /** All the stand-ins again. */
  private standIns(): void {
    this.root.updateMatrixWorld(true);
    this.lod.build();
    for (const s of this.servers) {
      s.renewed();
    }
  }

  /** The state of the server `k` (`state.ts`). */
  show(k: number, state: stateTypes.ServerState): void {
    if (this.servers[k]?.show(state) === true) {
      this.standIns();
    }
  }

  /** `dt` seconds of the game go by. */
  frame(dt: number): void {
    const built = this.servers.map((s) => s.frame(dt));
    if (built.includes(true)) {
      this.standIns();
    }
  }

  /** The rack runs: its lights and its fans at the time `t` (seconds). */
  run(t: number, on = true): void {
    for (const s of this.servers) {
      s.run(t, on);
    }
  }

  /** Its small parts, or all of it, as stand-ins by the zoom at its nearest point; `H`: the view's height in pixels. */
  see(cam: threeTypes.PerspectiveCamera, H: number): void {
    const box = SEEN.copy(this.box).applyMatrix4(this.root.matrixWorld);
    for (const s of this.servers) {
      s.see(cam, H);
    }
    // (only the stand-ins of what came or went since the last picture)
    for (const anchor of new Set(this.servers.flatMap((s) => s.renewed()))) {
      this.lod.renew(anchor);
    }
    this.lod.update(screenPx(box.distanceToPoint(cam.position), cam.fov, H));
  }

  dispose(): void {
    this.lod.dispose();
  }
}
