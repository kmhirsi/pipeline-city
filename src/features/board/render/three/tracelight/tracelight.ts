// The light that runs in the copper (docs/render/live.md "Activity"): the packets of a `BusFlow` and the glow of the power runs, on every lit lane of a board
// or a card, in one draw. The lanes are one still mesh (`ribbon.ts`); a small table of numbers, a row a lane, says what runs on each, and the
// shader does the rest from the clock. So a packet moves on every frame drawn, and nothing is built or sent while nothing new starts.
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DataTexture,
  DoubleSide,
  Float32BufferAttribute,
  FloatType,
  MaxEquation,
  Mesh,
  OneFactor,
  RGBAFormat,
  ShaderMaterial,
} from 'three';
import type * as threeTypes from 'three';
import { seeThrough } from '@/core/render/three/pick';
import type { BusFlow, Run } from '../../wiring/busflow';
import { ALWAYS } from '../../wiring/thinning';
import type { Lane } from '../../wiring/types';
import { ribbon } from './ribbon';
import { FRAG, SLOTS, VERT } from './shaders';

type LitLane = Parameters<typeof ribbon>[0][number];

/** A lane's row in the table: its own numbers, then its packets. */
const COLS = 1 + SLOTS,
  STRIDE = COLS * 4;
/** How far the glow reaches on the mask beside a lit trace (units). */
const HALO = 9;
/** A link wider than this lights each of its lanes less. */
const SHARED = 8;

export interface TraceLightOpts {
  lanes: readonly LitLane[];
  /** The lanes that carry power, not messages (`setPower`): dark but for the power view (`railsight.ts`). */
  power?: ReadonlySet<Lane>;
  powerColor?: string;
}

const rgbOf = (c: string): number => new Color(c).getHex();

/** The row's own numbers: length, power level (below 0: a power run with none), the gap (whole) plus a small random delay, and when its last packet is over. */
function firstCols(lanes: readonly LitLane[], power: ReadonlySet<Lane>): Float32Array<ArrayBuffer> {
  const data = new Float32Array(lanes.length * STRIDE);
  for (const [i, { lane, gap = ALWAYS }] of lanes.entries()) {
    data.set([lane.len, power.has(lane) ? -1e-6 : 0, Math.floor(gap) + ((i * 0.618) % 1), -1e9], i * STRIDE);
  }
  return data;
}

function geometryOf(lanes: readonly LitLane[]): BufferGeometry {
  const r = ribbon(lanes),
    g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(r.position, 3));
  g.setAttribute('aSide', new Float32BufferAttribute(r.side, 3));
  g.setAttribute('aWay', new Float32BufferAttribute(r.way, 4));
  g.setAttribute('aLook', new Float32BufferAttribute(r.look, 4));
  g.setIndex(r.index);
  g.computeBoundingSphere();
  return g;
}

export class TraceLight {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly rows = new Map<Lane, number>();
  /** The table the shader reads: `COLS` times 4 numbers a lane. */
  readonly data: Float32Array<ArrayBuffer>;
  private readonly tex: DataTexture;
  readonly u: Record<'uPixel' | 'uHalo' | 'uT' | 'uGain', { value: number }> & {
    uData: { value: DataTexture };
    uPower: { value: Color };
  };
  private rev = -1;
  /** Times go to the shader from here (ms): a long game's clock is too big for its numbers. */
  private epoch = 0;
  private lastEnd = -Infinity;

  constructor({ lanes, power = new Set(), powerColor = '#ffffff' }: TraceLightOpts) {
    for (const [i, { lane }] of lanes.entries()) {
      this.rows.set(lane, i);
    }
    this.data = firstCols(lanes, power);
    this.tex = new DataTexture(this.data, COLS, Math.max(1, lanes.length), RGBAFormat, FloatType);
    this.tex.needsUpdate = true;
    this.u = {
      uData: { value: this.tex },
      uPower: { value: new Color(powerColor) },
      uPixel: { value: 0.002 },
      uHalo: { value: HALO },
      uT: { value: 0 },
      uGain: { value: 1 },
    };
    this.mesh = seeThrough(
      new Mesh(
        geometryOf(lanes),
        new ShaderMaterial({
          uniforms: this.u,
          vertexShader: VERT,
          fragmentShader: FRAG,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          // (the brighter of the light and what is there, never their sum: the glows of a bundle's lanes made one white stroke)
          blending: CustomBlending,
          blendEquation: MaxEquation,
          blendSrc: OneFactor,
          blendDst: OneFactor,
          side: DoubleSide,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      ),
    );
    this.mesh.renderOrder = 5;
  }

  /** The current in the power runs: `level` (0 to 1) of each lane. */
  setPower(lane: Lane, level: number): void {
    const row = this.rows.get(lane),
      at = (row ?? 0) * STRIDE + 1;
    // (below 0 is a power run with none: 0 is a signal's lane)
    const v = Math.max(level, 0) || -1e-6,
      was = this.data[at] ?? 0;
    if (row !== undefined && (Math.abs(was - v) > 0.002 || Math.sign(was) !== Math.sign(v))) {
      this.data[at] = v;
      this.tex.needsUpdate = true;
    }
  }

  /** Put the packets of `flow` in the table, when a new one started or all were cleared. */
  private read(flow: BusFlow, now: number): void {
    if (flow.rev === this.rev) {
      return;
    }
    this.rev = flow.rev;
    if (now > this.lastEnd) {
      this.epoch = now;
    }
    const used = new Map<number, number>();
    for (let i = 0; i < this.data.length; i += STRIDE) {
      this.data.fill(0, i + 4, i + STRIDE);
      this.data[i + 3] = -1e9;
    }
    // (the newest first: a full lane drops its oldest)
    for (const r of flow.live.toReversed()) {
      this.put(r, used);
    }
    this.tex.needsUpdate = true;
  }

  private put(r: Run, used: Map<number, number>): void {
    const gain = r.gain * Math.min(1, Math.sqrt(SHARED / r.lanes.length)),
      t0 = r.t0 - this.epoch,
      end = r.end - this.epoch + 20,
      rgb = rgbOf(r.color);
    this.lastEnd = Math.max(this.lastEnd, end + this.epoch);
    for (const lane of r.lanes) {
      const row = this.rows.get(lane),
        k = row === undefined ? SLOTS : (used.get(row) ?? 0);
      if (row === undefined || k >= SLOTS) {
        continue;
      }
      used.set(row, k + 1);
      const at = row * STRIDE;
      this.data.set([t0, r.dur, r.dir * gain, rgb], at + 4 * (k + 1));
      this.data[at + 3] = Math.max(this.data[at + 3] ?? 0, end);
    }
  }

  /** Per frame, at the flow's clock `now` (ms). `pxH`: the view's height in pixels; `halo` false leaves the glow on the mask out (the lowest quality). */
  frame(flow: BusFlow, now: number, view: { cam: threeTypes.PerspectiveCamera; pxH: number; halo: boolean }): void {
    this.read(flow, now);
    const { u } = this;
    u.uT.value = now - this.epoch;
    u.uPixel.value = 2 / (view.cam.projectionMatrix.elements[5] * Math.max(1, view.pxH));
    u.uHalo.value = view.halo ? HALO : 0;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.tex.dispose();
  }
}
