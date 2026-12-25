// The room's own picture in the window's glass at night (`view.ts`): the room drawn from the eye mirrored in the glass, cut off at the glass's
// plane (the camera's near plane tilted to lie on it, so what stands behind the glass does not get in the way), small and in the frame's light.
// Only what glows is in it (`glowroom.ts`): the lamps, the screen and the LEDs (not the shelves' thin strips), not the surfaces they light. The
// window's quad lays it faintly over the city. It is drawn whole (`draw`), or a lot of the room a frame (`begin`, `step`): the last whole
// picture shows until the next one is done.
import {
  DoubleSide,
  FrontSide,
  Group,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';
import type * as threeTypes from 'three';
import { startPrograms } from '@/core/render/three/compile';
import type * as compileTypes from '@/core/render/three/compile';
import { KINDS, drawLot, roomOf } from './glowroom';
import type * as glowroomTypes from './glowroom';

export { NO_GLASS } from './glowroom';

/** The picture's size, as a share of the frame's: it is blurred anyway. */
const SCALE = 0.5;

/** The glass's plane: a point on it, and its normal toward the room. */
interface Glass {
  at: Vector3;
  n: Vector3;
}

/** The eye, the glass it looks into, and the frame's size. */
interface GlassView extends Glass {
  camera: PerspectiveCamera;
  fw: number;
  fh: number;
}

export class GlassMirror {
  /** The last whole picture, and from a world point to its uv there (divide by w). */
  target: WebGLRenderTarget | null = null;
  readonly uvOf = new Matrix4();
  /** The target of the picture under way (in turn with the other), the room it shows, and the next lot. */
  private next: WebGLRenderTarget | null = null;
  private room: glowroomTypes.Room | null = null;
  private lot = 0;
  private readonly cam = new PerspectiveCamera();
  private readonly plane = new Plane();
  private readonly clip = new Vector4();
  private readonly q = new Vector4();
  private readonly eye = new Vector3();
  private readonly dir = new Vector3();
  private readonly up = new Vector3();
  private readonly look = new Vector3();
  /** A black for each kind of mesh, front sided and then double sided: one program each, so a mesh's turn does not look its program up again. */
  private readonly blacks = [FrontSide, DoubleSide].flatMap((side) =>
    Array.from({ length: KINDS }, () => new MeshBasicMaterial({ color: 0, side })),
  );

  /**
   * Starts linking the blacks' programs (`compile.ts`) for the room's `scene`, whose lights are in their keys. (They cast no shadow: the picture's
   * render draws no shadow map, `step`.)
   */
  startPrograms(r: threeTypes.WebGLRenderer, scene: threeTypes.Scene): compileTypes.Program[] {
    const root = new Group(),
      g = new PlaneGeometry(1, 1);
    for (const [i, m] of this.blacks.entries()) {
      const kind = i % KINDS,
        o = kind ? new InstancedMesh(g, m, 1) : new Mesh(g, m);
      if (kind === 2 && o instanceof InstancedMesh) {
        o.instanceColor = new InstancedBufferAttribute(new Float32Array(3), 3);
      }
      root.add(o);
    }
    const out = startPrograms(r, root, { cam: this.cam, scene });
    g.dispose();
    return out;
  }

  /** A picture is under way. */
  get busy(): boolean {
    return this.room !== null;
  }

  /** The picture under way is given up. */
  drop(): void {
    this.room = null;
  }

  /** Draw the room as the glass (a plane through `at`, its normal `n` toward the room) shows it to `camera`. False when the eye is behind the glass. */
  draw(renderer: threeTypes.WebGLRenderer, scene: threeTypes.Scene, view: GlassView): boolean {
    scene.updateMatrixWorld();
    if (!this.begin(scene, view, 1)) {
      return false;
    }
    this.step(renderer);
    return true;
  }

  /** Starts a picture in `lots` steps: lists the room, draws nothing. False when the eye is behind the glass. */
  begin(scene: threeTypes.Scene, { camera, at, n, fw, fh }: GlassView, lots: number): boolean {
    this.room = null;
    const { eye } = this;
    camera.getWorldPosition(eye);
    const side = eye.clone().sub(at).dot(n);
    if (side <= 0) {
      return false;
    }
    this.mirrorCamera(camera, { at, n }, side);
    this.clipTo({ at, n });
    const w = Math.max(1, Math.round(fw * SCALE)),
      h = Math.max(1, Math.round(fh * SCALE));
    if (!this.next || this.next.width !== w || this.next.height !== h) {
      this.next?.dispose();
      this.next = new WebGLRenderTarget(w, h, { type: HalfFloatType });
    }
    this.room = roomOf(scene, this.blacks, lots);
    this.lot = 0;
    return true;
  }

  /** Draws the next lot of the picture under way. True when it is whole, and the one to show. */
  step(renderer: threeTypes.WebGLRenderer): boolean {
    const { room, next, lot, cam } = this;
    if (!room || !next) {
      return false;
    }
    const { scene } = room,
      { background } = scene,
      { shadowMap, autoClear } = renderer,
      { autoUpdate, needsUpdate } = shadowMap;
    renderer.setRenderTarget(next);
    // (nothing lights this picture: a shadow map due waits for the frame's own draw, which has every caster)
    shadowMap.autoUpdate = false;
    shadowMap.needsUpdate = false;
    // (the first lot clears the target to the room's background; a background clears it at any time)
    renderer.autoClear = lot === 0;
    scene.background = lot === 0 ? background : null;
    drawLot(room, lot, () => {
      renderer.render(scene, cam);
    });
    scene.background = background;
    renderer.autoClear = autoClear;
    shadowMap.autoUpdate = autoUpdate;
    shadowMap.needsUpdate = needsUpdate;
    this.lot++;
    if (this.lot < room.lots.length) {
      return false;
    }
    this.room = null;
    this.next = this.target;
    this.target = next;
    this.uvOf
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(this.lens)
      .multiply(cam.matrixWorldInverse);
    return true;
  }

  /** The camera's projection before its near plane is tilted. */
  private readonly lens = new Matrix4();

  /** Place the camera where the eye is mirrored in the glass, `side` in front of it. */
  private mirrorCamera(camera: PerspectiveCamera, { at, n }: Glass, side: number): void {
    const { cam, eye, dir, up, look } = this;
    camera.getWorldDirection(dir);
    up.set(0, 1, 0).applyQuaternion(camera.getWorldQuaternion(cam.quaternion));
    // the eye, where it looks and which way is up, each mirrored in the glass
    cam.position.copy(eye).addScaledVector(n, -2 * side);
    look.copy(eye).add(dir);
    look.addScaledVector(n, -2 * look.clone().sub(at).dot(n));
    cam.up.copy(up).addScaledVector(n, -2 * up.dot(n));
    cam.lookAt(look);
    cam.near = camera.near;
    cam.far = camera.far;
    cam.layers.mask = camera.layers.mask;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.lens.copy(camera.projectionMatrix);
  }

  /** The near plane tilted onto the glass (Lengyel's oblique projection). */
  private clipTo({ at, n }: Glass): void {
    const { cam, plane, clip, q } = this;
    plane.setFromNormalAndCoplanarPoint(n, at).applyMatrix4(cam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const p = cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x;
    p[6] = clip.y;
    p[10] = clip.z + 1;
    p[14] = clip.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  dispose(): void {
    this.room = null;
    this.target?.dispose();
    this.next?.dispose();
    for (const m of this.blacks) {
      m.dispose();
    }
  }
}
