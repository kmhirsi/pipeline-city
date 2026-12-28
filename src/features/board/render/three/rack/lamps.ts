// The small lights of a server in one draw (docs/render/rack.md "The lights"): one disc, a copy of it for each light, each its own colour. A light hangs on a part:
// when the part moves, or is not there, so does its light (`follow`).
import { Color, CircleGeometry, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, Vector3 } from 'three';
import type * as threeTypes from 'three';
import { SEG, withLow } from '@/core/render/three/geometry';
import { mm } from './plan';

/** The name of the lights' mesh. */
export const LIGHTS = 'server lights';
/** The colours the lights of a rack speak in: deep ones, as the camera's exposure in the room makes a pale one white. */
export const LIGHT = {
  off: 0x0b_0c_0e,
  ok: 0x12_d0_52,
  work: 0x12_b4_ff,
  wait: 0xff_8c_00,
  bad: 0xff_1e_38,
  find: 0x1e_62_ff,
} as const;
type Tone = keyof typeof LIGHT;
/** How much over white a lit one draws: enough to glow. */
const LIT = 1;

/** A light: the part it hangs on, its middle there (mm), its width and height (mm). It looks to the part's +z. */
interface Lamp {
  on: threeTypes.Object3D;
  at: readonly [number, number, number];
  size: readonly [number, number];
}

const gone = new Matrix4().makeScale(0, 0, 0),
  m = new Matrix4(),
  home = new Matrix4(),
  p = new Vector3();

const shownIn = (o: threeTypes.Object3D, root: threeTypes.Object3D): boolean => {
  for (let x: threeTypes.Object3D | null = o; x && x !== root; x = x.parent) {
    if (!x.visible) {
      return false;
    }
  }
  return true;
};

export class Lamps {
  readonly mesh: threeTypes.InstancedMesh;
  private readonly at: Lamp[] = [];
  private readonly tones: string[] = [];
  private readonly paint = new Color();

  /** `root`: the server; `most`: how many lights it can have. */
  constructor(
    private readonly root: threeTypes.Object3D,
    most: number,
  ) {
    // (from the room it is a pixel or two: `farlights.ts` takes the square)
    const disc = withLow(new CircleGeometry(0.5, SEG.part), () => new PlaneGeometry(0.9, 0.9));
    this.mesh = new InstancedMesh(disc, new MeshBasicMaterial({ color: 0xff_ff_ff }), most);
    this.mesh.count = 0;
    this.mesh.name = LIGHTS;
    this.mesh.frustumCulled = false;
    this.mesh.raycast = () => {
      // (a light is never picked: the part under it is)
    };
    root.add(this.mesh);
  }

  /** A new light, out. Returns its number. */
  add(lamp: Lamp): number {
    const i = this.at.push(lamp) - 1;
    this.mesh.count = this.at.length;
    this.set(i, 'off');
    return i;
  }

  /** The light `i` hangs on another part now (its live one). */
  move(i: number, on: threeTypes.Object3D): void {
    const lamp = this.at[i];
    if (lamp) {
      lamp.on = on;
    }
  }

  set(i: number, tone: Tone, level = 1): void {
    const key = `${tone}${level}`;
    if (this.tones[i] === key) {
      return;
    }
    this.tones[i] = key;
    this.paint.setHex(LIGHT[tone]);
    if (tone !== 'off') {
      this.paint.multiplyScalar(LIT * level);
    }
    this.mesh.setColorAt(i, this.paint);
    if (this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
  }

  /** Each light goes where its part is now. */
  follow(): void {
    this.root.updateMatrixWorld(true);
    home.copy(this.root.matrixWorld).invert();
    for (const [i, { on, at, size }] of this.at.entries()) {
      if (shownIn(on, this.root)) {
        m.makeScale(mm(size[0]), mm(size[1]), 1).setPosition(p.set(mm(at[0]), mm(at[1]), mm(at[2] + 0.3)));
        m.premultiply(on.matrixWorld).premultiply(home);
        this.mesh.setMatrixAt(i, m);
      } else {
        this.mesh.setMatrixAt(i, gone);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
