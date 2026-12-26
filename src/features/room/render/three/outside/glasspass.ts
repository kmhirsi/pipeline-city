// The room in the window's glass (`view.ts`): when its picture is drawn (`mirror.ts`), and the quad's uniforms for it.
import { Vector3 } from 'three';
import type * as threeTypes from 'three';
import { GlassMirror } from './mirror';
import type * as quadTypes from './quad';
import type * as compileTypes from '@/core/render/three/compile';

/**
 * With the eye still, that picture is drawn for each fourth picture of the city: its LEDs and its screen a few frames late do not show in so
 * faint a ghost.
 */
const MIRROR_EVERY = 4;
/** The frames a picture is drawn over when it takes its time (`flow`), and those from one still picture to the next (as `MIRROR_EVERY`). */
const LOTS = 3,
  STILL_FRAMES = 12;

export interface GlassFrame {
  /** How much the room shows in the glass at this hour. */
  at: number;
  camera: threeTypes.PerspectiveCamera;
  /** The window's quad and its material. */
  mesh: threeTypes.Mesh;
  quad: quadTypes.QuadMaterial;
  fw: number;
  fh: number;
  moved: boolean;
}

/** Runs `f` on this frame's eye and glass, without the window itself: it samples the picture, and the glass does not mirror what lies past it. */
function throughGlass(
  { camera, mesh, quad, fw, fh }: GlassFrame,
  f: (view: Parameters<GlassMirror['draw']>[2]) => boolean,
): boolean {
  const n = quad.uniforms.glassN.value.set(0, 0, 1).transformDirection(mesh.matrixWorld);
  mesh.visible = false;
  const seen = f({ camera, at: mesh.getWorldPosition(new Vector3()), n, fw, fh });
  mesh.visible = true;
  return seen;
}

export class RoomInGlass {
  private readonly mirror = new GlassMirror();
  /** The draws (`draw`) or the frames (`flow`) since the room's picture in the glass was drawn, and whether it shows. */
  private age = 0;
  private shown = false;
  /** The picture is of an eye on its way. */
  private going = false;

  /** The room in the glass, drawn whole; the eye still, only each few draws. */
  draw(renderer: threeTypes.WebGLRenderer, room: threeTypes.Scene, frame: GlassFrame): void {
    if (frame.at <= 0) {
      this.shown = false;
    } else if (frame.moved || !this.shown || this.going || ++this.age >= MIRROR_EVERY) {
      this.age = 0;
      this.going = false;
      this.shown = throughGlass(frame, (view) => this.mirror.draw(renderer, room, view));
      this.show(frame);
    }
    frame.quad.uniforms.mirrorK.value = this.shown ? frame.at : 0;
  }

  /**
   * One frame of the glass while the frames come fast: a lot of its next picture, and the last one meanwhile. `ahead`: the camera so many frames
   * on, for a picture that shows that much later.
   */
  flow(
    renderer: threeTypes.WebGLRenderer,
    room: threeTypes.Scene,
    { ahead, ...frame }: GlassFrame & { ahead: (frames: number) => threeTypes.PerspectiveCamera },
  ): void {
    const { mirror } = this;
    this.age++;
    if (frame.at <= 0) {
      this.shown = false;
      mirror.drop();
    } else if (mirror.busy) {
      if (mirror.step(renderer)) {
        this.shown = true;
        this.show(frame);
      }
    } else if (frame.moved || !this.shown || this.going || this.age >= STILL_FRAMES) {
      // (this frame lists the room, the next ones draw it: the picture shows from the last of them until the next picture's)
      const camera = frame.moved ? ahead(LOTS * 1.5 + 1) : frame.camera;
      this.age = 0;
      this.going = frame.moved;
      if (!throughGlass({ ...frame, camera }, (view) => mirror.begin(room, view, LOTS))) {
        this.shown = false;
      }
    }
    frame.quad.uniforms.mirrorK.value = this.shown ? frame.at : 0;
  }

  /** The quad takes the last whole picture. */
  private show({ quad }: GlassFrame): void {
    const { target, uvOf } = this.mirror,
      qu = quad.uniforms;
    if (this.shown && target) {
      qu.tMirror.value = target.texture;
      qu.mirrorOf.value.copy(uvOf);
      qu.mirrorPx.value.set(1 / target.width, 1 / target.height);
    }
  }

  startPrograms(r: threeTypes.WebGLRenderer, room: threeTypes.Scene): compileTypes.Program[] {
    return this.mirror.startPrograms(r, room);
  }

  dispose(): void {
    this.mirror.dispose();
  }
}
