// The small lights of one piece of the rack's gear (docs/render/rack.md "The gear"): every lens is a flat quad of one mesh, its colour in the vertices, so a switch
// with sixty lights is one draw, and a light that blinks writes four colours.
import { BufferAttribute, BufferGeometry, Color, Mesh, MeshBasicMaterial } from 'three';
import { LIGHT } from '../lamps';
import { mm } from './parts';

/** A lens (mm, the device's frame): its middle, its size, and whether it looks to the rear. */
export interface LampSpot {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  back?: boolean;
}

/** The colours of the gear's lights. */
export const LAMP = { green: LIGHT.ok, amber: LIGHT.wait, red: LIGHT.bad, cyan: LIGHT.work } as const;

/** How long a port's traffic light holds a state (seconds), and how bright a light is. */
export const BEAT = 0.06,
  LIT = 1.4;

/** Does the traffic light of port `p` shine in this beat, for a port that is `busy` (0 to 1)? */
export const blinks = (beat: number, p: number, busy: number): boolean =>
  ((beat * 37 + p * 53 + ((beat * beat) % 13)) % 16) / 16 < 0.15 + busy * 0.75;

/** A lens that is out: dark glass. */
const OUT = 0.006;
const tone = new Color();

export class Lamps {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private readonly rgb: Float32Array;
  private readonly held: number[];

  /** `out`: how bright a lens is that is out. In a dark corner the eye makes much of it. */
  constructor(
    spots: readonly LampSpot[],
    private readonly out = OUT,
  ) {
    const n = spots.length,
      pos = new Float32Array(n * 12),
      idx: number[] = [],
      g = new BufferGeometry();
    this.rgb = new Float32Array(n * 12).fill(out);
    this.held = spots.map(() => 0);
    for (const [k, s] of spots.entries()) {
      const side = s.back === true ? -1 : 1;
      for (const [j, [a, b]] of [[-1, -1] as const, [1, -1] as const, [1, 1] as const, [-1, 1] as const].entries()) {
        pos.set([mm(s.x + (side * a * s.w) / 2), mm(s.y + (b * s.h) / 2), mm(s.z)], (k * 4 + j) * 3);
      }
      idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    }
    g.setAttribute('position', new BufferAttribute(pos, 3));
    g.setAttribute('color', new BufferAttribute(this.rgb, 3));
    g.setIndex(idx);
    this.mesh = new Mesh(
      g,
      new MeshBasicMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2 }),
    );
    this.mesh.name = 'lamps';
  }

  /** The light `k` shines in `color` by `level` (0: out; over 1 it blooms). */
  set(k: number, color: number, level: number): void {
    const key = level > 0 ? color * 1000 + Math.round(level * 100) : 0;
    if (this.held[k] === undefined || this.held[k] === key) {
      return;
    }
    this.held[k] = key;
    const { out } = this;
    tone.set(color).multiplyScalar(level);
    for (let j = 0; j < 4; j++) {
      this.rgb.set([tone.r + out, tone.g + out, tone.b + out], (k * 4 + j) * 3);
    }
    this.mesh.geometry.getAttribute('color').needsUpdate = true;
  }
}
