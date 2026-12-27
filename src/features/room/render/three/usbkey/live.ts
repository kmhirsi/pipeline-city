// The key in a port as it works (docs: room.md "The client keys"): its light blinks while a program loads or a result is written, and stays green once the
// result is on it; from near, or in the data overlay, its body fades to show its board and the data that runs on it.
import {
  AdditiveBlending,
  CapsuleGeometry,
  CircleGeometry,
  Color,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Vector3,
} from 'three';
import { fadeTree } from '@/core/render/three/artlod';
import { paint, shareTex } from '@/core/render/three/geometry';
import { seeThrough } from '@/core/render/three/pick';
import { SPECS } from './dims';
import { LANES, insideOf, lightAt, wayAt } from './inside';
import { keyGeos, keyMat } from './model';
import type { Form, KeyActivity, KeyLook, Texture } from './types';

/** What a frame tells the key: what the PC does with it, if the PC has power, the calm clock (s), the pixels a unit takes, if the data overlay is on. */
export interface KeyFrame {
  does: KeyActivity;
  powered: boolean;
  t: number;
  px: number;
  lens: boolean;
}

/** The light's colours: at work, done, waiting. */
const WORK = new Color(0x3b_e3_ff),
  DONE = new Color(0x58_e0_8a),
  WAIT = new Color(0x2a_6e_7c),
  OUT = new Color(0x0b_14_16);
/** The key's length on the screen (px) from where its body starts to fade, and where it has: near, and in the overlay. */
const FADE = { near: [820, 1100], lens: [110, 200] } as const;
const LONG = 1300,
  GHOST = 0.05;
/** The bits on a lane, and how much of the way they go in a second. */
const BITS = 6,
  PACE = 0.55;

const at = new Vector3(),
  size = new Vector3(),
  level = new Quaternion(),
  m4 = new Matrix4();
/** How much of the body is left at this length on the screen. */
const left = (long: number, [from, to]: readonly [number, number]): number =>
  1 - Math.min(1, Math.max(0, (long - from) / (to - from)));

let glow: Texture | null = null;
const glowTex = (): Texture | null =>
  (glow ??= shareTex(
    paint({ w: 64, h: 64 }, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.9)');
      g.addColorStop(0.3, 'rgba(255,255,255,0.25)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
  ));

/** A flat shape that lies on the key, face up. */
function flat(geo: PlaneGeometry | CircleGeometry | RingGeometry, m: MeshBasicMaterial): Mesh {
  const o = seeThrough(new Mesh(geo, m));
  o.rotation.x = -Math.PI / 2;
  return o;
}

/** How bright a working light is at `t`: quick, uneven blinks, as of a stick that is read. */
function blink(t: number): number {
  const beat = Math.floor(t * 7),
    odd = Math.abs(Math.sin(beat * 12.9898) * 43_758.5453) % 1,
    u = (t * 7) % 1;
  return odd < 0.25 ? 1 : 0.25 + 0.75 * Math.min(1, Math.abs(u - 0.5) * 4);
}

export class PortKey {
  readonly g = new Group();
  private readonly form: Form;
  private readonly body: Mesh;
  private readonly lamp: MeshBasicMaterial;
  private readonly halo: MeshBasicMaterial;
  /** The light's disc and its glow: they stand in the window, and on the board once the case is gone. */
  private readonly lit: readonly Mesh[];
  private board: Group | null = null;
  private bits: InstancedMesh | null = null;
  /** The light or the data moves: the next frame is wanted. */
  busy = false;

  constructor(look: KeyLook) {
    const { form } = look,
      { r, ring } = SPECS[form].lamp,
      geos = keyGeos(look, true),
      steel = new Mesh(geos.plug, keyMat());
    this.form = form;
    this.body = new Mesh(geos.body, keyMat());
    this.lamp = new MeshBasicMaterial({ color: OUT });
    this.halo = new MeshBasicMaterial({
      map: glowTex(),
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      opacity: 0,
    });
    for (const o of [this.body, steel]) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
    const wide = ring ? r * 3.6 : r * 7;
    this.lit = [
      flat(ring ? new RingGeometry(r - 7, r + 5, 40) : new CircleGeometry(r * 0.72, 16), this.lamp),
      flat(new PlaneGeometry(wide, wide), this.halo),
    ];
    this.g.add(this.body, steel, ...this.lit);
    this.place(1);
  }

  /** The key as this frame has it. */
  step(f: KeyFrame): void {
    const works = f.powered && (f.does === 'ingesting' || f.does === 'flashing' || f.does === 'enumerating');
    this.busy = works;
    this.shine(f, works);
    const long = LONG * f.px,
      a = Math.min(left(long, FADE.near), f.lens ? left(long, FADE.lens) : 1);
    if (a < 1 && !this.board) {
      this.open();
    }
    fadeTree(this.body, GHOST + (1 - GHOST) * a);
    this.body.castShadow = a > 0.5;
    this.place(a);
    if (this.board && this.bits) {
      this.board.visible = a < 1;
      this.bits.visible = a < 1 && works;
      if (this.bits.visible) {
        this.run(this.bits, f);
      }
    }
  }

  /** The light in its window, or on the board as the body goes (`a`: how much of it is left). */
  private place(a: number): void {
    const { x, y, z } = SPECS[this.form].lamp;
    for (const [i, o] of this.lit.entries()) {
      o.position.set(...lightAt(this.form)).lerp(at.set(x, z, -y), a);
      o.position.y += 1.6 * (i + 1);
    }
  }

  private shine({ does, powered, t }: KeyFrame, works: boolean): void {
    let k = 0;
    if (works) {
      k = blink(t);
      this.lamp.color.copy(OUT).lerp(WORK, k);
      this.halo.color.copy(WORK);
    } else if (powered && does === 'done') {
      k = 0.8;
      this.lamp.color.copy(DONE);
      this.halo.color.copy(DONE);
    } else {
      this.lamp.color.copy(powered ? WAIT : OUT);
    }
    this.halo.opacity = k * 0.42;
  }

  /** The board and the data on it, made when they first show. */
  private open(): void {
    this.board = insideOf(this.form);
    const m = new MeshBasicMaterial({ color: WORK });
    this.bits = seeThrough(
      new InstancedMesh(new CapsuleGeometry(4, 20, 3, 8).rotateZ(Math.PI / 2), m, LANES.length * BITS),
    );
    this.bits.frustumCulled = false;
    this.g.add(this.board, this.bits);
  }

  /** The bits on their way: out of the flash as a program loads, back into it as a result is written. */
  private run(bits: InstancedMesh, { does, t }: KeyFrame): void {
    for (const [l, lane] of LANES.entries()) {
      for (let i = 0; i < BITS; i++) {
        const u = (t * PACE + (i + l * 0.37) / BITS) % 1,
          s = does === 'flashing' ? 1 - u : u,
          small = Math.min(1, u * 12, (1 - u) * 12);
        at.set(...wayAt(this.form, lane, s));
        bits.setMatrixAt(l * BITS + i, m4.compose(at, level, size.setScalar(small)));
      }
    }
    bits.instanceMatrix.needsUpdate = true;
  }
}
